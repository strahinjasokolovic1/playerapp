import http from 'http';
import https from 'https';
import { IPTV_USER_AGENT, cleanServerUrl, normalizeQueryValue } from './iptv';

export const buildXtreamTargetUrl = (query: Record<string, unknown>) => {
  const serverUrl = normalizeQueryValue(query.serverUrl);
  const username = normalizeQueryValue(query.username);
  const password = normalizeQueryValue(query.password);
  const action = normalizeQueryValue(query.action);
  const categoryId = normalizeQueryValue(query.category_id);
  const seriesId = normalizeQueryValue(query.series_id);
  const vodId = normalizeQueryValue(query.vod_id);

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

export const mergeXtreamInput = (req: { query?: unknown; body?: unknown }): Record<string, unknown> => {
  const query = req.query && typeof req.query === 'object' ? (req.query as Record<string, unknown>) : {};
  let body: Record<string, unknown> = {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
    } catch {
      body = {};
    }
  } else if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    body = req.body as Record<string, unknown>;
  }
  return { ...query, ...body };
};

export async function fetchXtreamBody(targetUrl: string, timeoutMs = 120000) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const run = (url: string, hops: number) => {
      if (hops <= 0) {
        reject(new Error('Too many redirects from Xtream API'));
        return;
      }

      const client = url.startsWith('https:') ? https : http;
      const req = client.get(
        url,
        {
          headers: {
            'User-Agent': IPTV_USER_AGENT,
            Accept: 'application/json, text/plain, */*',
          },
          timeout: timeoutMs,
        },
        (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400 && res.headers.location) {
            try {
              const nextUrl = new URL(res.headers.location, url).href;
              res.resume();
              run(nextUrl, hops - 1);
            } catch (error) {
              reject(error);
            }
            return;
          }

          const chunks: Buffer[] = [];
          res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
          res.on('end', () => {
            resolve({ status, body: Buffer.concat(chunks).toString('utf8') });
          });
          res.on('error', reject);
        }
      );

      req.on('timeout', () => {
        req.destroy();
        reject(Object.assign(new Error('Xtream API request timed out'), { name: 'AbortError' }));
      });
      req.on('error', reject);
    };

    run(targetUrl, 5);
  });
};
