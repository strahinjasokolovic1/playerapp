import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { IPTV_USER_AGENT, cleanServerUrl, normalizeQueryValue } from './iptv';

dns.setDefaultResultOrder('ipv4first');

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
  let rawBody = req.body;
  if (Buffer.isBuffer(rawBody)) {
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

export const describeFetchError = (err: any) => {
  const parts = [err?.message, err?.code, err?.cause?.message, err?.cause?.code].filter(
    (value, index, all) => Boolean(value) && all.indexOf(value) === index
  );
  return parts.join(' | ') || 'Unknown Xtream fetch error';
};

const lookupIpv4 = (hostname: string) =>
  new Promise<string>((resolve, reject) => {
    dns.lookup(hostname, { family: 4 }, (error, address) => {
      if (error) reject(error);
      else resolve(address);
    });
  });

export async function fetchXtreamBody(targetUrl: string, timeoutMs = 120000) {
  const parsed = new URL(targetUrl);
  const ipv4 = await lookupIpv4(parsed.hostname);
  const isHttps = parsed.protocol === 'https:';
  const port = Number(parsed.port) || (isHttps ? 443 : 80);

  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const lib = isHttps ? https : http;
    const req = lib.request(
      {
        protocol: parsed.protocol,
        hostname: ipv4,
        port,
        path: `${parsed.pathname}${parsed.search}`,
        method: 'GET',
        family: 4,
        timeout: timeoutMs,
        servername: isHttps ? parsed.hostname : undefined,
        headers: {
          Host: parsed.hostname,
          'User-Agent': IPTV_USER_AGENT,
          Accept: 'application/json, text/plain, */*',
          Connection: 'close',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          const nextUrl = new URL(res.headers.location, targetUrl).href;
          fetchXtreamBody(nextUrl, timeoutMs).then(resolve, reject);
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
    req.end();
  });
}
