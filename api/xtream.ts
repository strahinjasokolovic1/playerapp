import { IPTV_USER_AGENT, cleanServerUrl, normalizeQueryValue, pickClient } from './_lib/iptv.js';

export default function handler(req: any, res: any) {
  const serverUrl = normalizeQueryValue(req.query?.serverUrl);
  const username = normalizeQueryValue(req.query?.username);
  const password = normalizeQueryValue(req.query?.password);
  const action = normalizeQueryValue(req.query?.action);
  const categoryId = normalizeQueryValue(req.query?.category_id);
  const seriesId = normalizeQueryValue(req.query?.series_id);
  const vodId = normalizeQueryValue(req.query?.vod_id);

  if (!serverUrl || !username || !password) {
    res.status(400).json({ error: 'Missing serverUrl, username, or password' });
    return;
  }

  let targetUrl = `${cleanServerUrl(serverUrl)}/player_api.php?username=${encodeURIComponent(
    username
  )}&password=${encodeURIComponent(password)}`;

  if (action) targetUrl += `&action=${encodeURIComponent(action)}`;
  if (categoryId) targetUrl += `&category_id=${encodeURIComponent(categoryId)}`;
  if (seriesId) targetUrl += `&series_id=${encodeURIComponent(seriesId)}`;
  if (vodId) targetUrl += `&vod_id=${encodeURIComponent(vodId)}`;

  try {
    const client = pickClient(targetUrl);
    const proxyReq = client.get(
      targetUrl,
      {
        headers: {
          'User-Agent': IPTV_USER_AGENT,
          Accept: 'application/json, text/plain, */*',
        },
        timeout: 10000,
      },
      (proxyRes) => {
        let body = '';
        proxyRes.on('data', (chunk) => (body += chunk));
        proxyRes.on('end', () => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          try {
            res.status(200).json(JSON.parse(body));
          } catch {
            res.status(200).send(body);
          }
        });
      }
    );

    proxyReq.on('error', (err) => {
      res.status(500).json({ error: `Xtream API request failed: ${err.message}` });
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
}
