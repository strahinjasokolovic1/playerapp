import http from 'http';
import https from 'https';

export const IPTV_USER_AGENT = 'IPTVSmarters/1.0.0 (VLC/3.0.0)';
export const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

export const pickClient = (url: string) => (url.startsWith('https') ? https : http);

export const normalizeQueryValue = (value: unknown): string | undefined => {
  if (Array.isArray(value)) {
    return value[0] == null ? undefined : String(value[0]);
  }
  if (value == null || value === '') return undefined;
  return String(value);
};

export const cleanServerUrl = (serverUrl: string) => {
  let cleanServer = serverUrl.trim();
  if (!cleanServer.startsWith('http://') && !cleanServer.startsWith('https://')) {
    cleanServer = `http://${cleanServer}`;
  }
  return cleanServer.replace(/\/+$/, '');
};

export const fetchWithRedirects = (
  targetUrl: string,
  headers: Record<string, string>,
  redirectsLeft = 5
): Promise<{ proxyRes: http.IncomingMessage; finalUrl: string }> =>
  new Promise((resolve, reject) => {
    const makeReq = (currentUrl: string, hops: number) => {
      if (hops <= 0) {
        reject(new Error('Too many redirects from stream provider'));
        return;
      }

      const client = pickClient(currentUrl);
      const proxyReq = client.get(currentUrl, { headers, timeout: 15000 }, (proxyRes) => {
        proxyReq.setTimeout(0);

        if (
          proxyRes.statusCode &&
          proxyRes.statusCode >= 300 &&
          proxyRes.statusCode < 400 &&
          proxyRes.headers.location
        ) {
          try {
            const nextUrl = new URL(proxyRes.headers.location, currentUrl).href;
            proxyRes.resume();
            makeReq(nextUrl, hops - 1);
          } catch (error) {
            reject(error);
          }
          return;
        }

        resolve({ proxyRes, finalUrl: currentUrl });
      });

      proxyReq.on('error', reject);
      proxyReq.on('timeout', () => {
        proxyReq.destroy();
        reject(new Error('Stream request timed out'));
      });
    };

    makeReq(targetUrl, redirectsLeft);
  });

export const inferSubtitleFormat = (url: string, contentType?: string): 'srt' | 'vtt' | null => {
  const lowerUrl = url.toLowerCase();
  const lowerType = (contentType || '').toLowerCase();

  if (lowerUrl.includes('.vtt') || lowerType.includes('text/vtt')) return 'vtt';
  if (lowerUrl.includes('.srt') || lowerType.includes('subrip')) return 'srt';
  return null;
};

export const convertSrtToVtt = (srtText: string) => {
  const normalized = srtText.replace(/^\uFEFF/, '').replace(/\r+/g, '');
  const body = normalized.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${body}`;
};

export const getRequestBaseUrl = (req: any) => {
  const protoHeader = normalizeQueryValue(req.headers?.['x-forwarded-proto']);
  const hostHeader = normalizeQueryValue(req.headers?.['x-forwarded-host']) || normalizeQueryValue(req.headers?.host);
  const protocol = protoHeader || 'https';
  return `${protocol}://${hostHeader}`;
};

export async function fetchRemoteText(
  url: string,
  timeoutMs = 90000
): Promise<{ status: number; contentType: string; body: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': BROWSER_USER_AGENT,
        Accept: '*/*',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    const body = await res.text();
    return {
      status: res.status,
      contentType: res.headers.get('content-type') || 'text/plain; charset=utf-8',
      body,
    };
  } finally {
    clearTimeout(timer);
  }
}
