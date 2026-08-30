const IPTV_USER_AGENT = 'IPTVSmarters/1.0.0 (VLC/3.0.0)';
const CACHE_TTL_MS = 20 * 60 * 1000;
const cache = new Map();

const applyCors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
};

const asString = (value) => {
  if (Array.isArray(value)) return value[0] == null ? undefined : String(value[0]);
  if (value == null || value === '') return undefined;
  return String(value);
};

const cleanServerUrl = (serverUrl) => {
  let cleanServer = String(serverUrl).trim();
  if (!cleanServer.startsWith('http://') && !cleanServer.startsWith('https://')) {
    cleanServer = `http://${cleanServer}`;
  }
  return cleanServer.replace(/\/+$/, '');
};

const decodeBody = (rawBody) => {
  if (rawBody == null) return {};
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  if (typeof rawBody === 'object') return rawBody;
  return {};
};

const mergeInput = (req) => {
  const query = req.query && typeof req.query === 'object' ? req.query : {};
  return { ...query, ...decodeBody(req.body) };
};

const buildXtreamTargetUrl = (input) => {
  const serverUrl = asString(input.serverUrl);
  const username = asString(input.username);
  const password = asString(input.password);
  const action = asString(input.action);
  const categoryId = asString(input.category_id);
  const seriesId = asString(input.series_id);
  const vodId = asString(input.vod_id);

  if (!serverUrl || !username || !password) {
    return { error: 'Missing serverUrl, username, or password' };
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

const describeFetchError = (err) => {
  const parts = [err?.message, err?.code, err?.cause?.message, err?.cause?.code].filter(
    (value, index, all) => Boolean(value) && all.indexOf(value) === index
  );
  return parts.join(' | ') || 'Unknown Xtream fetch error';
};

async function ensureJsonBody(req) {
  if (req.body !== undefined || req.method !== 'POST') return;
  if (req.readableEnded) {
    req.body = {};
    return;
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk));
  }
  const raw = chunks.join('');
  req.body = raw ? raw : {};
}

async function fetchXtreamBody(targetUrl) {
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

export default async function handler(req, res) {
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
    if (built.error) {
      res.status(400).json({ error: built.error });
      return;
    }

    const cached = cache.get(built.targetUrl);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.status(200).send(cached.body);
      return;
    }

    const remote = await fetchXtreamBody(built.targetUrl);
    if (remote.status >= 400) {
      res.status(502).json({ error: `Xtream API returned HTTP ${remote.status}` });
      return;
    }

    cache.set(built.targetUrl, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      body: remote.body,
    });
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900');
    res.status(200).send(remote.body);
  } catch (err) {
    if (res.headersSent) return;
    applyCors(res);
    const message = err?.name === 'AbortError' ? 'Xtream API request timed out' : describeFetchError(err);
    res.status(500).json({ error: `Xtream API request failed: ${message}` });
  }
}
