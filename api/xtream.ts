import { buildXtreamTargetUrl, describeFetchError, fetchXtreamBody, mergeXtreamInput } from './_lib/xtreamFetch';
import { applyCachedHeaders, getCachedResponse, setCachedResponse } from './_lib/responseCache';

const applyCors = (res: { setHeader: (name: string, value: string) => void }) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
};

async function ensureJsonBody(req: any) {
  if (req.body !== undefined || req.method !== 'POST') return;
  if (req.readableEnded) {
    req.body = {};
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) {
    req.body = {};
    return;
  }
  try {
    req.body = JSON.parse(raw);
  } catch {
    req.body = {};
  }
}

async function handleXtream(req: any, res: any) {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  await ensureJsonBody(req);
  const built = buildXtreamTargetUrl(mergeXtreamInput(req));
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

  const remote = await fetchXtreamBody(built.targetUrl);
  if (remote.status >= 400) {
    res.status(502).json({ error: `Xtream API returned HTTP ${remote.status}` });
    return;
  }

  setCachedResponse(cacheKey, 'application/json; charset=utf-8', remote.body);
  applyCachedHeaders(res, 'application/json; charset=utf-8');
  res.status(200).send(remote.body);
}

export default async function handler(req: any, res: any) {
  try {
    await handleXtream(req, res);
  } catch (err: any) {
    if (res.headersSent) return;
    applyCors(res);
    const message = err?.name === 'AbortError' ? 'Xtream API request timed out' : describeFetchError(err);
    res.status(500).json({ error: `Xtream API request failed: ${message}` });
  }
}
