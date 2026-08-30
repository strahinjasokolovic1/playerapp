import { IPTV_USER_AGENT, cleanServerUrl, normalizeQueryValue } from './iptv.js';

export const buildXtreamTargetUrl = (query: Record<string, unknown>) => {
  const serverUrl = normalizeQueryValue(query.serverUrl as string | string[] | undefined);
  const username = normalizeQueryValue(query.username as string | string[] | undefined);
  const password = normalizeQueryValue(query.password as string | string[] | undefined);
  const action = normalizeQueryValue(query.action as string | string[] | undefined);
  const categoryId = normalizeQueryValue(query.category_id as string | string[] | undefined);
  const seriesId = normalizeQueryValue(query.series_id as string | string[] | undefined);
  const vodId = normalizeQueryValue(query.vod_id as string | string[] | undefined);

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

export async function fetchXtreamBody(targetUrl: string, timeoutMs = 120000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': IPTV_USER_AGENT,
        Accept: 'application/json, text/plain, */*',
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
