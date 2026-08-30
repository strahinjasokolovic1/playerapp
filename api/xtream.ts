import { buildXtreamTargetUrl, fetchXtreamBody } from './_lib/xtreamFetch.js';
import { applyCachedHeaders, getCachedResponse, setCachedResponse } from './_lib/responseCache.js';

export default async function handler(req: any, res: any) {
  const built = buildXtreamTargetUrl(req.query || {});
  if ('error' in built) {
    res.status(400).json({ error: built.error });
    return;
  }

  const cacheKey = `xtream:${built.targetUrl}`;
  const cached = getCachedResponse(cacheKey);
  if (cached) {
    applyCachedHeaders(res, cached.contentType);
    res.status(200).send(cached.body);
    return;
  }

  try {
    const remote = await fetchXtreamBody(built.targetUrl);
    if (remote.status >= 400) {
      res.status(remote.status).json({ error: `Xtream API returned HTTP ${remote.status}` });
      return;
    }

    let payload: string = remote.body;
    let contentType = 'application/json; charset=utf-8';
    try {
      payload = JSON.stringify(JSON.parse(remote.body));
    } catch {
      contentType = 'text/plain; charset=utf-8';
    }

    setCachedResponse(cacheKey, contentType, payload);
    applyCachedHeaders(res, contentType);
    res.status(200).send(payload);
  } catch (err: any) {
    const message = err?.name === 'AbortError' ? 'Xtream API request timed out' : err.message;
    res.status(500).json({ error: `Xtream API request failed: ${message}` });
  }
}
