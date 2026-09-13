export const withHttpsUrl = (url: string) => {
  if (/^http:\/\//i.test(url)) return url.replace(/^http:\/\//i, 'https://');
  return url;
};

export const isHttpsPage = () =>
  typeof window !== 'undefined' && window.location.protocol === 'https:';

export const isBlockedMixedContentUrl = (url: string) =>
  isHttpsPage() && /^http:\/\//i.test(url);

export const isHlsProxyUrl = (url: string) => url.includes('/api/proxy/hls');

export const buildPlaybackCandidates = (
  directUrl: string,
  proxiedUrl = '',
  hlsProxyUrl = ''
) => {
  const candidates: string[] = [];
  const httpsUpgrade = /^http:\/\//i.test(directUrl) ? withHttpsUrl(directUrl) : '';
  // HTTPS pages + HTTP streams must use same-origin proxy first (mixed content).
  // Otherwise try the provider URL from the viewer's IP first — datacenter proxies are often 511'd.
  const preferDirect = !isBlockedMixedContentUrl(directUrl);

  if (preferDirect) {
    if (directUrl) candidates.push(directUrl);
    if (httpsUpgrade && httpsUpgrade !== directUrl) candidates.push(httpsUpgrade);
    if (hlsProxyUrl) candidates.push(hlsProxyUrl);
  } else {
    if (hlsProxyUrl) candidates.push(hlsProxyUrl);
    if (httpsUpgrade) candidates.push(httpsUpgrade);
    if (directUrl) candidates.push(directUrl);
  }

  if (proxiedUrl && proxiedUrl !== hlsProxyUrl) candidates.push(proxiedUrl);
  return candidates.filter((url, index) => url && candidates.indexOf(url) === index);
};
