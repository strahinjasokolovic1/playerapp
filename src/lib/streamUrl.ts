export const withHttpsUrl = (url: string) => {
  if (/^http:\/\//i.test(url)) return url.replace(/^http:\/\//i, 'https://');
  return url;
};

export const isHttpsPage = () =>
  typeof window !== 'undefined' && window.location.protocol === 'https:';

export const isBlockedMixedContentUrl = (url: string) =>
  isHttpsPage() && /^http:\/\//i.test(url);

export const buildPlaybackCandidates = (directUrl: string, proxiedUrl = '') => {
  const candidates: string[] = [];
  if (/^http:\/\//i.test(directUrl)) {
    candidates.push(withHttpsUrl(directUrl));
  }
  if (directUrl) candidates.push(directUrl);
  if (proxiedUrl) candidates.push(proxiedUrl);
  return candidates.filter((url, index) => url && candidates.indexOf(url) === index);
};
