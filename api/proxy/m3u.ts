import { fetchWithRedirects, IPTV_USER_AGENT, normalizeQueryValue } from '../_lib/iptv.js';

export default async function handler(req: any, res: any) {
  const url = normalizeQueryValue(req.query?.url);
  if (!url) {
    res.status(400).json({ error: "Missing 'url' query parameter" });
    return;
  }

  try {
    const { proxyRes } = await fetchWithRedirects(url, {
      'User-Agent': IPTV_USER_AGENT,
      Accept: '*/*',
    });

    res.setHeader('Content-Type', proxyRes.headers['content-type'] || 'text/plain');
    res.setHeader('Access-Control-Allow-Origin', '*');
    proxyRes.pipe(res);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
