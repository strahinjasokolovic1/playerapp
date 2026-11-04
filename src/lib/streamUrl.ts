export const withHttpsUrl = (url: string) => {
  if (/^http:\/\//i.test(url)) return url.replace(/^http:\/\//i, 'https://');
  return url;
};

export const isHttpsPage = () =>
  typeof window !== 'undefined' && window.location.protocol === 'https:';

export const isBlockedMixedContentUrl = (url: string) =>
  isHttpsPage() && /^http:\/\//i.test(url);

const uniqueUrls = (candidates: string[]) =>
  candidates.filter((url, index) => url && candidates.indexOf(url) === index);

export const expandLiveStreamUrls = (directUrl: string) => {
  if (!directUrl) return [];
  const urls = [directUrl];
  if (/\/live\/.+\.m3u8(\?|$)/i.test(directUrl)) {
    urls.push(directUrl.replace(/\.m3u8(\?|$)/i, '.ts$1'));
  }
  return uniqueUrls(urls);
};

export const buildPlaybackCandidates = (
  directUrl: string,
  proxiedUrl = '',
  hlsProxyUrl = '',
  pageIsHttps = false
) => {
  const httpDirect = /^http:\/\//i.test(directUrl);
  const mixedContent = pageIsHttps && httpDirect;
  const httpsUpgrade = httpDirect ? withHttpsUrl(directUrl) : '';

  if (mixedContent) {
    return uniqueUrls([hlsProxyUrl, proxiedUrl, httpsUpgrade]);
  }

  if (proxiedUrl) {
    return uniqueUrls([proxiedUrl, directUrl, httpsUpgrade, hlsProxyUrl]);
  }

  return uniqueUrls([directUrl, httpsUpgrade, hlsProxyUrl]);
};
