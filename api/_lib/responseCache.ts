const CACHE_TTL_MS = 20 * 60 * 1000;

export const PLAYLIST_CACHE_CONTROL = 'public, max-age=900, s-maxage=1200';

type CacheEntry = {
  expiresAt: number;
  contentType: string;
  body: string;
};

const store = new Map<string, CacheEntry>();

export function getCachedResponse(key: string): CacheEntry | null {
  const hit = store.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    store.delete(key);
    return null;
  }
  return hit;
}

export function setCachedResponse(key: string, contentType: string, body: string) {
  store.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    contentType,
    body,
  });
}

export function applyCachedHeaders(res: { setHeader: (name: string, value: string) => void }, contentType: string) {
  res.setHeader('Content-Type', contentType);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', PLAYLIST_CACHE_CONTROL);
  res.setHeader('Vary', 'Accept-Encoding');
}
