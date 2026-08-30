import { applyCachedHeaders, getCachedResponse, setCachedResponse } from './_lib/responseCache';

export const config = {
  runtime: 'nodejs',
  maxDuration: 60,
};

const IPTV_USER_AGENT = 'IPTVSmarters/1.0.0 (VLC/3.0.0)';

const applyCors = (res: { setHeader: (name: string, value: string) => void }) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
};

const asString = (value: unknown): string | undefined => {
  if (Array.isArray(value)) return value[0] == null ? undefined : String(value[0]);
  if (value == null || value === '') return undefined;
  return String(value);
};

const cleanServerUrl = (serverUrl: string) => {
  let cleanServer = serverUrl.trim();
  if (!cleanServer.startsWith('http://') && !cleanServer.startsWith('https://')) {
    cleanServer = `http://${cleanServer}`;
  }
  return cleanServer.replace(/\/+$/, '');
};

const mergeInput = (req: { query?: unknown; body?: unknown }): Record<string, unknown> => {
  const query = req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : {};
  let rawBody: unknown = req.body;
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(rawBody)) {
    rawBody = rawBody.toString('utf8');
  }

  let body: Record<string, unknown> = {};
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      body = {};
    }
  } else if (rawBody && typeof rawBody === 'object') {
    body = rawBody as Record<string, unknown>;
  }
  return { ...query, ...body };
};

const buildXtreamTargetUrl = (input: Record<string, unknown>) => {
  const serverUrl = asString(input.serverUrl);
  const username = asString(input.username);
  const password = asString(input.password);
  const action = asString(input.action);
  const categoryId = asString(input.category_id);
  const seriesId = asString(input.series_id);
  const vodId = asString(input.vod_id);

  if (!serverUrl || !username || !password) {
    return { error: 'Missing serverUrl, username, or password' as const };
  }

  let targetUrl = `${cleanServerUrl(serverUrl)}/player_api.php?username=${encodeURIComponent(
    username
  )}&password=${encodeURIComponent(password)}`;

  if (action) targetUrl += `&action=${encodeURIComponent(action)}`;
  if (categoryId) targetUrl += `&category_id=${encodeURIComponent(categoryId)}`;
  if (seriesId) targetUrl += `&series_id=${encodeURIComponent(seriesId)}`;
  if (vodId) targetUrl += `&vod_id=${encodeURIComponent(vodId)}`;

  return { targetUrl };
};

const describeFetchError = (err: any) => {
  const parts = [err?.message, err?.code, err?.cause?.message, err?.cause?.code].filter(
    (value, index, all) => Boolean(value) && all.indexOf(value) === index
  );
  return parts.join(' | ') || 'Unknown Xtream fetch error';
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

async function fetchXtreamBody(targetUrl: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 55000);
  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': IPTV_USER_AGENT,
        Accept: 'application/json, text/plain, */*',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    return { status: res.status, body: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: any, res: any) {
  try {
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
    const built = buildXtreamTargetUrl(mergeInput(req));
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
  } catch (err: any) {
    if (res.headersSent) return;
    applyCors(res);
    const message = err?.name === 'AbortError' ? 'Xtream API request timed out' : describeFetchError(err);
    res.status(500).json({ error: `Xtream API request failed: ${message}` });
  }
}
