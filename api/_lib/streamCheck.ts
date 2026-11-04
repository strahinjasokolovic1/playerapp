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

type ProbeResult = 'alive' | 'dead' | 'inconclusive' | 'hevc';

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
      if (bytes < 4096) firstChunks.push(value);
      bytes += value.length;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  const first = new Uint8Array(Math.min(4096, firstChunks.reduce((n, c) => n + c.length, 0)));
  let offset = 0;
  for (const chunk of firstChunks) {
    const part = chunk.subarray(0, first.length - offset);
    first.set(part, offset);
    offset += part.length;
    if (offset >= first.length) break;
  }
  return { bytes, text, first };
}

// Finds the video codecs declared in an MPEG-TS segment (PAT -> PMT -> elementary stream types).
// 0x24 = HEVC/H.265, which browsers (hls.js on Android/desktop Chrome) can't play from TS.
const tsStreamTypes = (buf: Uint8Array): number[] => {
  const types: number[] = [];
  let pmtPid = -1;
  for (let off = 0; off + 188 <= buf.length; off += 188) {
    if (buf[off] !== 0x47) break;
    const pusi = (buf[off + 1] & 0x40) !== 0;
    const pid = ((buf[off + 1] & 0x1f) << 8) | buf[off + 2];
    const afc = (buf[off + 3] >> 4) & 0x3;
    if (!pusi || !(afc & 0x1)) continue;
    let p = off + 4;
    if (afc & 0x2) p += 1 + buf[p];
    p += 1 + buf[p]; // pointer field
    const end = off + 188;
    if (p + 12 > end) continue;
    const sectionLength = ((buf[p + 1] & 0x0f) << 8) | buf[p + 2];
    const sectionEnd = Math.min(end, p + 3 + sectionLength - 4);
    if (pid === 0 && buf[p] === 0x00) {
      for (let q = p + 8; q + 4 <= sectionEnd; q += 4) {
        const programNumber = (buf[q] << 8) | buf[q + 1];
        if (programNumber !== 0) {
          pmtPid = ((buf[q + 2] & 0x1f) << 8) | buf[q + 3];
          break;
        }
      }
    } else if (pid === pmtPid && buf[p] === 0x02) {
      const programInfoLength = ((buf[p + 10] & 0x0f) << 8) | buf[p + 11];
      for (let q = p + 12 + programInfoLength; q + 5 <= sectionEnd; ) {
        types.push(buf[q]);
        q += 5 + (((buf[q + 3] & 0x0f) << 8) | buf[q + 4]);
      }
      break;
    }
  }
  return types;
};

const HEVC_STREAM_TYPE = 0x24;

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
    // Video is flowing, but in a codec the browser can't decode → endless "Loading stream…".
    // Only devices with HEVC decoding can play it – the client decides.
    if (tsStreamTypes(first).includes(HEVC_STREAM_TYPE)) return 'hevc';
    return 'alive'; // binary media (MP4 / HLS segment) is flowing
  }

  // HEVC declared in the master playlist (CODECS="hvc1..." / "hev1...") only plays where the device decodes it.
  const variantCodecs = [...trimmed.matchAll(/CODECS="([^"]+)"/gi)].map((m) => m[1].toLowerCase());
  if (variantCodecs.length > 0 && variantCodecs.every((c) => /\b(hvc1|hev1)/.test(c))) return 'hevc';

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

async function probeStream(url: string): Promise<ProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_DEADLINE_MS);
  try {
    return await probeUrl(url, controller.signal, 0);
  } catch {
    return 'dead'; // network error, DNS failure, timeout
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function checkStreamUrls(
  input: unknown
): Promise<{ results: Record<string, boolean>; hevc: string[] }> {
  const urls = Array.isArray(input) ? [...new Set(input.filter(isHttpUrl))].slice(0, MAX_URLS_PER_CHECK) : [];
  const results: Record<string, boolean> = {};
  const hevc: string[] = [];
  let cursor = 0;
  const worker = async () => {
    while (cursor < urls.length) {
      const url = urls[cursor++];
      const result = await probeStream(url);
      results[url] = result !== 'dead';
      if (result === 'hevc') hevc.push(url);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PROBE_CONCURRENCY, urls.length) }, worker));
  return { results, hevc };
}
