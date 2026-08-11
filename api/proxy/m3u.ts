import { IPTV_USER_AGENT, pickClient, normalizeQueryValue } from '../_lib/iptv.js';

export default function handler(req: any, res: any) {
  const url = normalizeQueryValue(req.query?.url);
  if (!url) {
    res.status(400).json({ error: "Missing 'url' query parameter" });
    return;
  }

  try {
    const client = pickClient(url);
    const proxyReq = client.get(
      url,
      {
        headers: {
          'User-Agent': IPTV_USER_AGENT,
          Accept: '*/*',
        },
      },
      (proxyRes) => {
        if (
          proxyRes.statusCode &&
          proxyRes.statusCode >= 300 &&
          proxyRes.statusCode < 400 &&
          proxyRes.headers.location
        ) {
          res.redirect(`/api/proxy/m3u?url=${encodeURIComponent(proxyRes.headers.location)}`);
          return;
        }

        res.setHeader('Content-Type', proxyRes.headers['content-type'] || 'text/plain');
        res.setHeader('Access-Control-Allow-Origin', '*');
        proxyRes.pipe(res);
      }
    );

    proxyReq.on('error', (err) => {
      res.status(500).json({ error: `Failed to fetch M3U playlist: ${err.message}` });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
