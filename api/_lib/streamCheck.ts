// Lightweight liveness probe for public M3U channels.
// A stream counts as alive when it answers with HTTP < 400 within the timeout and,
// for HLS playlists, the body actually looks like an M3U playlist.

const PROBE_USER_AGENT = 'VLC/3.0.18 LibVLC/3.0.18';
const PROBE_TIMEOUT_MS = 7000;
export const MAX_URLS_PER_CHECK = 40;
const PROBE_CONCURRENCY = 20;
const INCONCLUSIVE_STATUSES = new Set([401, 403, 429, 451]);

const isHttpUrl = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\//i.test(value) && value.length < 4096;

async function probeStream(url: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': PROBE_USER_AGENT, Accept: '*/*' },
      redirect: 'follow',
      signal: controller.signal,
    });
    // 401/403/429/451 usually mean geo-blocking or rate limiting from the *server's* location,
    // not a dead stream – the viewer's device may still play it, so don't hide those.
    if (INCONCLUSIVE_STATUSES.has(res.status)) {
      controller.abort();
      return true;
    }
    if (res.status >= 400) {
      controller.abort();
      return false;
    }

    const reader = res.body?.getReader();
    if (!reader) return true;

    // Read only the first chunk(s) – enough to recognise a playlist without downloading video.
    let head = '';
    let received = 0;
    while (received < 2048) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      received += value.length;
      head += new TextDecoder().decode(value);
    }
    controller.abort();

    if (received === 0) return false;
    const looksLikePlaylist = /\.m3u8?(\?|$)/i.test(url) || /mpegurl/i.test(res.headers.get('content-type') || '');
    if (looksLikePlaylist) return head.includes('#EXTM3U');
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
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
