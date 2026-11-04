// Liveness probe for public M3U channels.
// It mirrors what a player does: load the playlist, follow a master playlist to its first
// variant, and make sure the first media segment actually returns data. A channel whose
// manifest loads but whose segments are dead (endless "Loading stream…") counts as offline.

const PROBE_USER_AGENT = 'VLC/3.0.18 LibVLC/3.0.18';
const PROBE_DEADLINE_MS = 10000; // total budget per channel (manifest + variant + segment)
export const MAX_URLS_PER_CHECK = 40;
const PROBE_CONCURRENCY = 20;
const MAX_TEXT_BYTES = 64 * 1024;
const MAX_PLAYLIST_DEPTH = 3;

// 401/403/429/451 usually mean geo-blocking or rate limiting from the *server's* location,
// not a dead stream – the viewer's device may still play it, so don't hide those.
const INCONCLUSIVE_STATUSES = new Set([401, 403, 429, 451]);

type ProbeResult = 'alive' | 'dead' | 'inconclusive';

const isHttpUrl = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\//i.test(value) && value.length < 4096;

async function readHead(
  res: Response,
  maxBytes: number
): Promise<{ bytes: number; text: string; first: Uint8Array }> {
  const reader = res.body?.getReader();
  if (!reader) return { bytes: 0, text: '', first: new Uint8Array() };
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  const firstChunks: Uint8Array[] = [];
  try {
    while (bytes < maxBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      if (bytes < 1024) firstChunks.push(value);
      bytes += value.length;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const first = new Uint8Array(Math.min(1024, firstChunks.reduce((n, c) => n + c.length, 0)));
  let offset = 0;
  for (const chunk of firstChunks) {
    const part = chunk.subarray(0, first.length - offset);
    first.set(part, offset);
    offset += part.length;
    if (offset >= first.length) break;
  }
  return { bytes, text, first };
}

// MPEG-TS packets are 188 bytes and start with sync byte 0x47.
const looksLikeMpegTs = (head: Uint8Array) =>
  head.length >= 189 && head[0] === 0x47 && head[188] === 0x47;

const resolveUri = (uri: string, base: string) => {
  try {
    return new URL(uri, base).href;
  } catch {
    return '';
  }
};

async function probeUrl(url: string, signal: AbortSignal, depth: number): Promise<ProbeResult> {
  const res = await fetch(url, {
    headers: { 'User-Agent': PROBE_USER_AGENT, Accept: '*/*' },
    redirect: 'follow',
    signal,
  });
  if (INCONCLUSIVE_STATUSES.has(res.status)) {
    res.body?.cancel().catch(() => {});
    // An http:// stream can't be played directly from an https page, so the phone also has to go
    // through the server – if the server is blocked, the viewer is too.
    return url.startsWith('http://') ? 'dead' : 'inconclusive';
  }
  if (res.status >= 400) {
    res.body?.cancel().catch(() => {});
    return 'dead';
  }

  const finalUrl = res.url || url;
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const { bytes, text, first } = await readHead(res, MAX_TEXT_BYTES);
  if (bytes === 0) return 'dead';

  const trimmed = text.replace(/^﻿/, '').trimStart();
  const isPlaylist = trimmed.startsWith('#EXTM3U');
  const expectedPlaylist = /\.m3u8?(\?|$)/i.test(finalUrl) || contentType.includes('mpegurl');

  if (!isPlaylist) {
    // An error page instead of a playlist / video.
    if (expectedPlaylist) return 'dead';
    if (contentType.includes('text/html') || /^<(!doctype|html)/i.test(trimmed)) return 'dead';
    // Some servers label media segments text/plain; only the top-level URL must not be text.
    if (depth === 0 && (contentType.startsWith('text/') || contentType.includes('json'))) return 'dead';
    // A bare MPEG-TS stream (no HLS playlist) can't be played by browsers – hls.js needs a playlist.
    if (depth === 0 && (contentType.includes('mp2t') || looksLikeMpegTs(first))) return 'dead';
    return 'alive'; // binary media (MP4 / HLS segment) is flowing
  }

  if (depth >= MAX_PLAYLIST_DEPTH) return 'alive';

  const lines = trimmed.split(/\r?\n/).map((l) => l.trim());
  const firstUri = lines.find((l) => l && !l.startsWith('#'));
  if (!firstUri) {
    // Master playlists can reference audio/video renditions only via URI="..."
    const tagUri = trimmed.match(/URI="([^"]+)"/)?.[1];
    if (!tagUri) return 'dead';
    const next = resolveUri(tagUri, finalUrl);
    return next ? probeUrl(next, signal, depth + 1) : 'dead';
  }

  const next = resolveUri(firstUri, finalUrl);
  if (!next) return 'dead';
  // Master playlist → first variant; media playlist → first segment.
  return probeUrl(next, signal, depth + 1);
}

async function probeStream(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_DEADLINE_MS);
  try {
    const result = await probeUrl(url, controller.signal, 0);
    return result !== 'dead';
  } catch {
    return false; // network error, DNS failure, timeout
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function checkStreamUrls(input: unknown): Promise<Record<string, boolean>> {
  const urls = Array.isArray(input) ? [...new Set(input.filter(isHttpUrl))].slice(0, MAX_URLS_PER_CHECK) : [];
  const results: Record<string, boolean> = {};
  let cursor = 0;
  const worker = async () => {
    while (cursor < urls.length) {
      const url = urls[cursor++];
      results[url] = await probeStream(url);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PROBE_CONCURRENCY, urls.length) }, worker));
  return results;
}
