import { fetchWithRedirects, IPTV_USER_AGENT, normalizeQueryValue } from '../_lib/iptv.js';

export default async function handler(req: any, res: any) {
  const streamUrl = normalizeQueryValue(req.query?.url);
  if (!streamUrl) {
    res.status(400).send('Missing stream URL');
    return;
  }

  try {
    const requestHeaders: Record<string, string> = {
      'User-Agent': IPTV_USER_AGENT,
      Accept: '*/*',
    };

    if (req.headers.range) {
      requestHeaders.Range = req.headers.range as string;
    }
    if (req.headers.referer) {
      requestHeaders.Referer = req.headers.referer as string;
    }
    if (req.headers.origin) {
      requestHeaders.Origin = req.headers.origin as string;
    }

    const { proxyRes, finalUrl } = await fetchWithRedirects(streamUrl, requestHeaders);

    if (proxyRes.statusCode && proxyRes.statusCode >= 400) {
      res.status(proxyRes.statusCode).send(`IPTV Stream Server returned error ${proxyRes.statusCode}`);
      return;
    }

    const contentType = String(proxyRes.headers['content-type'] || '').toLowerCase();
    const isM3u8 =
      finalUrl.includes('.m3u8') ||
      contentType.includes('mpegurl') ||
      contentType.includes('m3u8') ||
      contentType.includes('apple.mpegurl');

    req.setTimeout(0);
    res.setTimeout(0);
    req.socket?.setTimeout(0);
    req.on('close', () => {
      proxyRes.destroy();
    });

    if (isM3u8) {
      let bodyData = '';
      proxyRes.setEncoding('utf8');
      proxyRes.on('data', (chunk) => {
        bodyData += chunk;
      });
      proxyRes.on('end', () => {
        const lines = bodyData.split(/\r?\n/);
        const rewrittenLines = lines.map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return line;

          if (trimmed.startsWith('#')) {
            return trimmed.replace(/URI="([^"]+)"/g, (match, uri) => {
              try {
                const absUri = new URL(uri, finalUrl).href;
                return `URI="/api/proxy/stream?url=${encodeURIComponent(absUri)}"`;
              } catch {
                return match;
              }
            });
          }

          try {
            const absUrl = new URL(trimmed, finalUrl).href;
            return `/api/proxy/stream?url=${encodeURIComponent(absUrl)}`;
          } catch {
            return line;
          }
        });

        const modifiedPlaylist = rewrittenLines.join('\n');
        res.writeHead(200, {
          'Content-Type': 'application/vnd.apple.mpegurl; charset=utf-8',
          'Content-Length': Buffer.byteLength(modifiedPlaylist),
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': '*',
          'Cache-Control': 'no-cache',
        });
        res.end(modifiedPlaylist);
      });
      return;
    }

    const statusCode = proxyRes.statusCode || 200;
    const responseHeaders: Record<string, any> = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, HEAD, OPTIONS',
      'accept-ranges': proxyRes.headers['accept-ranges'] || 'bytes',
    };

    if (proxyRes.headers['content-type']) {
      responseHeaders['content-type'] = proxyRes.headers['content-type'];
    } else if (finalUrl.includes('.mp4')) {
      responseHeaders['content-type'] = 'video/mp4';
    } else if (finalUrl.includes('.ts')) {
      responseHeaders['content-type'] = 'video/mp2t';
    } else if (finalUrl.includes('.mkv')) {
      responseHeaders['content-type'] = 'video/x-matroska';
    }

    if (proxyRes.headers['content-length']) {
      responseHeaders['content-length'] = proxyRes.headers['content-length'];
    }
    if (proxyRes.headers['content-range']) {
      responseHeaders['content-range'] = proxyRes.headers['content-range'];
    }

    res.writeHead(statusCode, responseHeaders);
    proxyRes.pipe(res);
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(500).send(`Error initiating stream: ${err.message}`);
    }
  }
}
