import http from 'http';
import https from 'https';

export const IPTV_USER_AGENT = 'IPTVSmarters/1.0.0 (VLC/3.0.0)';

export const pickClient = (url: string) => (url.startsWith('https') ? https : http);

export const normalizeQueryValue = (value: string | string[] | undefined): string | undefined => {
  if (Array.isArray(value)) return value[0];
  return value;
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
