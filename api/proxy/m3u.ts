import { fetchRemoteText, normalizeQueryValue } from '../_lib/iptv.js';

export default async function handler(req: any, res: any) {
  const url = normalizeQueryValue(req.query?.url);
  if (!url) {
    res.status(400).json({ error: "Missing 'url' query parameter" });
    return;
  }

  try {
    const remote = await fetchRemoteText(url);
    if (remote.status >= 400) {
      res.status(remote.status).json({ error: `Upstream M3U returned HTTP ${remote.status}` });
      return;
    }

    res.setHeader('Content-Type', remote.contentType || 'text/plain; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(200).send(remote.body);
  } catch (err: any) {
    res.status(500).json({ error: `Failed to fetch M3U playlist: ${err.message}` });
  }
}
