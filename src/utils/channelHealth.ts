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
const SEARCH_BATCH_SIZE = 8; // a batch answers all at once, so small ones let search results appear sooner
const CHECK_TIMEOUT_MS = 30000;
const GIVE_UP_RETRY_MS = 60000; // don't keep hammering the check endpoint when it fails
const inFlight = new Set<string>();
const gaveUpAt = new Map<string, number>();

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

/**
 * True while there is no verdict yet for this URL. If the check can't give one (endpoint down, static
 * hosting, unsupported URL) this turns false, so channels are shown rather than held back forever.
 */
export const isHealthCheckPending = (streamUrl: string) =>
  !!streamUrl &&
  !isFresh(cache[streamUrl]) &&
  Date.now() - (gaveUpAt.get(streamUrl) ?? 0) >= GIVE_UP_RETRY_MS;

const giveUp = (urls: string[]) => {
  const now = Date.now();
  urls.forEach((u) => gaveUpAt.set(u, now));
  notify();
};

export const markStreamHealth = (streamUrl: string, ok: boolean) => {
  if (!streamUrl) return;
  cache[streamUrl] = { ok, at: Date.now() };
  persist();
  notify();
};

export const clearChannelHealthCache = () => {
  cache = {};
  gaveUpAt.clear();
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
    // Cancelled before an answer: let anyone waiting on these URLs request them again.
    if (signal?.aborted) notify();
  }
}

async function runCheck(urls: string[], signal?: AbortSignal) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CHECK_TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  signal?.addEventListener('abort', onCallerAbort);
  try {
    const res = await fetch(buildApiUrl('/api/proxy/check'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ urls }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Health check HTTP ${res.status}`);
    const payload = (await res.json()) as { results?: Record<string, boolean>; hevc?: string[] };
    const hevc = new Set(payload.hevc || []);
    const now = Date.now();
    for (const url of urls) {
      // HEVC/H.265 streams only play where this device can decode HEVC.
      const ok = hevc.has(url) && !canPlayHevc() ? false : payload.results?.[url];
      if (typeof ok === 'boolean') cache[url] = { ok, at: now };
      else gaveUpAt.set(url, now); // e.g. not an http(s) URL – the server can't check it
    }
    persist();
    notify();
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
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
          giveUp(batch);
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

/**
 * Checks the given stream URLs right away (skipping ones already known or in flight).
 * Resolves once every URL has a verdict or was given up on, including ones another check was already running for.
 */
export function requestHealthCheck(urls: string[]): Promise<void> {
  const unique = [...new Set(urls)];
  const toCheck = unique.filter((u) => isHealthCheckPending(u) && !inFlight.has(u));
  for (let i = 0; i < toCheck.length; i += SEARCH_BATCH_SIZE) {
    const batch = toCheck.slice(i, i + SEARCH_BATCH_SIZE);
    void checkBatch(batch).catch(() => giveUp(batch));
  }
  return new Promise((resolve) => {
    const finish = () => {
      listeners.delete(onChange);
      window.clearTimeout(timer);
      resolve();
    };
    const onChange = () => {
      if (!unique.some(isHealthCheckPending)) finish();
    };
    const timer = window.setTimeout(finish, CHECK_TIMEOUT_MS + 5000);
    listeners.add(onChange);
    onChange();
  });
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
