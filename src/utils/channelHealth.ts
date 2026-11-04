import { useEffect, useRef, useState } from 'react';
import { Channel } from '../types';
import { buildApiUrl } from '../lib/api';

// Remembers which stream URLs are dead/alive so offline channels can be hidden.
// Results are cached in localStorage so the check does not rerun on every app start.

const STORAGE_KEY = 'iptv_channel_health_v4';
const DEAD_TTL_MS = 6 * 60 * 60 * 1000; // re-test dead channels after 6h
const ALIVE_TTL_MS = 12 * 60 * 60 * 1000;
const BATCH_SIZE = 40;
const PARALLEL_BATCHES = 4;
const inFlight = new Set<string>();

type HealthEntry = { ok: boolean; at: number };
type HealthMap = Record<string, HealthEntry>;

const readCache = (): HealthMap => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as HealthMap) : {};
  } catch {
    return {};
  }
};

let cache: HealthMap = readCache();
let persistTimer: number | null = null;
const listeners = new Set<() => void>();

const persist = () => {
  if (persistTimer) return;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    const now = Date.now();
    for (const [url, entry] of Object.entries(cache)) {
      if (now - entry.at > (entry.ok ? ALIVE_TTL_MS : DEAD_TTL_MS)) delete cache[url];
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
    } catch {
      // storage full or unavailable – keep in memory only
    }
  }, 1000);
};

const notify = () => listeners.forEach((fn) => fn());

const isFresh = (entry: HealthEntry | undefined) =>
  !!entry && Date.now() - entry.at < (entry.ok ? ALIVE_TTL_MS : DEAD_TTL_MS);

export const isChannelDead = (streamUrl: string) => {
  const entry = cache[streamUrl];
  return isFresh(entry) && entry.ok === false;
};

export const markStreamHealth = (streamUrl: string, ok: boolean) => {
  if (!streamUrl) return;
  cache[streamUrl] = { ok, at: Date.now() };
  persist();
  notify();
};

export const clearChannelHealthCache = () => {
  cache = {};
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  notify();
};

let hevcSupport: boolean | null = null;
const canPlayHevc = () => {
  if (hevcSupport !== null) return hevcSupport;
  try {
    const MS = (window as any).ManagedMediaSource || window.MediaSource;
    hevcSupport = Boolean(
      MS?.isTypeSupported?.('video/mp4; codecs="hvc1.1.6.L93.B0"') ||
        MS?.isTypeSupported?.('video/mp4; codecs="hev1.1.6.L93.B0"')
    );
  } catch {
    hevcSupport = false;
  }
  return hevcSupport;
};

async function checkBatch(allUrls: string[], signal?: AbortSignal) {
  const urls = allUrls.filter((u) => !inFlight.has(u));
  if (urls.length === 0) return;
  urls.forEach((u) => inFlight.add(u));
  try {
    await runCheck(urls, signal);
  } finally {
    urls.forEach((u) => inFlight.delete(u));
  }
}

async function runCheck(urls: string[], signal?: AbortSignal) {
  const res = await fetch(buildApiUrl('/api/proxy/check'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls }),
    signal,
  });
  if (!res.ok) throw new Error(`Health check HTTP ${res.status}`);
  const payload = (await res.json()) as { results?: Record<string, boolean>; hevc?: string[] };
  const hevc = new Set(payload.hevc || []);
  const now = Date.now();
  for (const url of urls) {
    // HEVC/H.265 streams only play where this device can decode HEVC.
    const ok = hevc.has(url) && !canPlayHevc() ? false : payload.results?.[url];
    if (typeof ok === 'boolean') cache[url] = { ok, at: now };
  }
  persist();
  notify();
}

/**
 * Probes the given channels in the background (via the server, to avoid CORS)
 * and returns a version counter that changes whenever new results arrive.
 */
export function useChannelHealth(channels: Channel[], enabled: boolean, priorityChannels: Channel[] = []) {
  const [version, setVersion] = useState(0);
  const [checking, setChecking] = useState(false);
  const runIdRef = useRef(0);

  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  useEffect(() => {
    if (!enabled || channels.length === 0) {
      setChecking(false);
      return;
    }

    const runId = ++runIdRef.current;
    const controller = new AbortController();
    const pending = [...new Set(channels.map((c) => c.streamUrl).filter((u) => u && !isFresh(cache[u])))];
    if (pending.length === 0) {
      setChecking(false);
      return;
    }

    setChecking(true);
    let cursor = 0;
    const worker = async () => {
      while (cursor < pending.length && !controller.signal.aborted) {
        const batch = pending.slice(cursor, cursor + BATCH_SIZE);
        cursor += BATCH_SIZE;
        try {
          await checkBatch(batch, controller.signal);
        } catch {
          if (controller.signal.aborted) return;
          // endpoint unavailable (e.g. static hosting) – stop quietly, show everything
          cursor = pending.length;
        }
      }
    };

    void Promise.all(Array.from({ length: PARALLEL_BATCHES }, worker)).finally(() => {
      if (runIdRef.current === runId) setChecking(false);
    });

    return () => controller.abort();
  }, [channels, enabled]);

  // Channels currently on screen are checked first, so a big playlist cleans up where you are looking.
  const priorityKey = priorityChannels.map((c) => c.streamUrl).join('\n');
  useEffect(() => {
    if (!enabled || !priorityKey) return;
    const urls = [...new Set(priorityKey.split('\n'))].filter((u) => u && !isFresh(cache[u]) && !inFlight.has(u));
    for (let i = 0; i < urls.length; i += BATCH_SIZE) {
      void checkBatch(urls.slice(i, i + BATCH_SIZE)).catch(() => {});
    }
  }, [priorityKey, enabled]);

  return { version, checking };
}

/** Checks the given stream URLs right away (skipping ones already known or in flight). */
export function requestHealthCheck(urls: string[]): Promise<void> {
  const pending = [...new Set(urls)].filter((u) => u && !isFresh(cache[u]) && !inFlight.has(u));
  const jobs: Promise<void>[] = [];
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    jobs.push(checkBatch(pending.slice(i, i + BATCH_SIZE)).catch(() => {}));
  }
  return Promise.all(jobs).then(() => undefined);
}

/** Re-renders the caller whenever new health results arrive. */
export function useHealthVersion() {
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const onChange = () => setVersion((v) => v + 1);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return version;
}
