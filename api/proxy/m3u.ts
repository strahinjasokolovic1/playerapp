import { fetchRemoteText, normalizeQueryValue } from '../_lib/iptv.js';
import { applyCachedHeaders, getCachedResponse, setCachedResponse } from '../_lib/responseCache.js';

export default async function handler(req: any, res: any) {
  const url = normalizeQueryValue(req.query?.url);
  if (!url) {
    res.status(400).json({ error: "Missing 'url' query parameter" });
    return;
  }

  const cacheKey = `m3u:${url}`;
  const cached = getCachedResponse(cacheKey);
  if (cached) {
    applyCachedHeaders(res, cached.contentType);
    res.status(200).send(cached.body);
    return;
  }

  try {
    const remote = await fetchRemoteText(url, 90000);
    if (remote.status >= 400) {
      res.status(remote.status).json({ error: `Upstream M3U returned HTTP ${remote.status}` });
      return;
    }

    const contentType = remote.contentType || 'text/plain; charset=utf-8';
    setCachedResponse(cacheKey, contentType, remote.body);
    applyCachedHeaders(res, contentType);
    res.status(200).send(remote.body);
  } catch (err: any) {
    const message = err?.name === 'AbortError' ? 'M3U request timed out' : err.message;
    res.status(500).json({ error: `Failed to fetch M3U playlist: ${message}` });
  }
}
