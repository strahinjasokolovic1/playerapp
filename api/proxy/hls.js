const IPTV_USER_AGENTS = [
  'IPTVSmarters/1.0.0 (VLC/3.0.0)',
  'VLC/3.0.18 LibVLC/3.0.18',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
];

const applyCors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,HEAD,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range, Accept');
};

const asString = (value) => {
  if (Array.isArray(value)) return value[0] == null ? undefined : String(value[0]);
  if (value == null || value === '') return undefined;
  return String(value);
};

const proxyPath = (targetUrl) => `/api/proxy/hls?url=${encodeURIComponent(targetUrl)}`;

const panelHeaders = (targetUrl, userAgent) => {
  let origin = '';
  try {
    origin = new URL(targetUrl).origin;
  } catch {
    origin = '';
  }
  const headers = {
    'User-Agent': userAgent,
    Accept: '*/*',
    'Accept-Language': 'en-US,en;q=0.9',
  };
  if (origin) {
    headers.Referer = `${origin}/`;
    headers.Origin = origin;
  }
  return headers;
};

const rewritePlaylist = (body, baseUrl) =>
  body
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return trimmed.replace(/URI="([^"]+)"/g, (match, uri) => {
          try {
            return `URI="${proxyPath(new URL(uri, baseUrl).href)}"`;
          } catch {
            return match;
          }
        });
      }
      try {
        return proxyPath(new URL(trimmed, baseUrl).href);
      } catch {
        return line;
      }
    })
    .join('\n');

async function fetchUpstream(targetUrl) {
  let last = null;
  for (const userAgent of IPTV_USER_AGENTS) {
    last = await fetch(targetUrl, {
      headers: panelHeaders(targetUrl, userAgent),
      redirect: 'follow',
    });
    if (last.ok) return last;
    if (![401, 403, 407, 511].includes(last.status)) return last;
  }
  return last;
}

export default async function handler(req, res) {
  applyCors(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const targetUrl = asString(req.query?.url);
  if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
    res.status(400).json({ error: 'Missing or invalid url' });
    return;
  }
  if (targetUrl.includes('/api/proxy/hls')) {
    res.status(400).json({ error: 'Invalid url' });
    return;
  }

  try {
    const upstream = await fetchUpstream(targetUrl);
    if (!upstream) {
      res.status(502).json({ error: 'Upstream request failed' });
      return;
    }

    if (!upstream.ok) {
      const hint =
        upstream.status === 511
          ? 'IPTV server blocked this cloud IP (HTTP 511). Streams work on localhost; Vercel IPs are often denied.'
          : `Upstream returned HTTP ${upstream.status}`;
      res.status(502).json({ error: hint });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    const finalUrl = upstream.url || targetUrl;
    const isM3u8 =
      finalUrl.includes('.m3u8') ||
      contentType.includes('mpegurl') ||
      contentType.includes('m3u8');

    if (isM3u8) {
      const body = await upstream.text();
      const rewritten = body.includes('#EXTM3U') ? rewritePlaylist(body, finalUrl) : body;
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.status(200).send(rewritten);
      return;
    }

    const buffer = Buffer.from(await upstream.arrayBuffer());
    if (contentType) res.setHeader('Content-Type', contentType);
    else if (finalUrl.includes('.ts')) res.setHeader('Content-Type', 'video/mp2t');
    else if (finalUrl.includes('.mp4')) res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.status(200).send(buffer);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ error: `HLS proxy failed: ${err?.message || 'unknown error'}` });
    }
  }
}
