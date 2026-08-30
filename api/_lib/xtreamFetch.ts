import dns from 'dns';
import { IPTV_USER_AGENT, cleanServerUrl, normalizeQueryValue } from './iptv';

const preferIpv4 = () => {
  try {
    dns.setDefaultResultOrder('ipv4first');
  } catch {
    // Some runtimes reject this; fetching can still succeed.
  }
};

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

export const describeFetchError = (err: any) => {
  const parts = [err?.message, err?.code, err?.cause?.message, err?.cause?.code].filter(
    (value, index, all) => Boolean(value) && all.indexOf(value) === index
  );
  return parts.join(' | ') || 'Unknown Xtream fetch error';
};

export async function fetchXtreamBody(targetUrl: string, timeoutMs = 120000) {
  preferIpv4();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': IPTV_USER_AGENT,
        Accept: 'application/json, text/plain, */*',
        Connection: 'close',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    const body = await res.text();
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}
