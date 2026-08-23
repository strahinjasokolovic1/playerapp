import { buildApiUrl } from '../lib/api';
import { parseM3uContent, ParsedM3uResult } from './m3uParser';

const NESTED_PLAYLIST_LIMIT = 30;

const looksLikeM3u = (text: string) => /#EXTM3U|#EXTINF/i.test(text);

export const isPlaylistFileUrl = (url: string) => {
  const clean = url.split('?')[0].toLowerCase();
  return clean.endsWith('.m3u') && !clean.endsWith('.m3u8');
};

export async function fetchM3uText(url: string): Promise<string> {
  const proxyUrl = buildApiUrl(`/api/proxy/m3u?url=${encodeURIComponent(url)}`);
  const response = await fetch(proxyUrl, {
    headers: {
      Accept: 'application/x-mpegURL, application/vnd.apple.mpegurl, text/plain, */*',
    },
  });

  if (!response.ok) {
    throw new Error(`M3U playlist returned HTTP ${response.status}`);
  }

  return response.text();
}

const collectNestedPlaylistUrls = (parsed: ParsedM3uResult): string[] => {
  const urls = [
    ...parsed.channels.map((item) => item.streamUrl),
    ...parsed.movies.map((item) => item.streamUrl),
    ...parsed.series.flatMap((series) =>
      series.seasons.flatMap((season) => season.episodes.map((episode) => episode.streamUrl))
    ),
  ];

  return Array.from(new Set(urls.filter(isPlaylistFileUrl)));
};

const dropPlaylistFileEntries = (parsed: ParsedM3uResult): ParsedM3uResult => {
  const channels = parsed.channels.filter((item) => !isPlaylistFileUrl(item.streamUrl));
  const movies = parsed.movies.filter((item) => !isPlaylistFileUrl(item.streamUrl));
  const series = parsed.series
    .map((entry) => ({
      ...entry,
      seasons: entry.seasons.map((season) => ({
        ...season,
        episodes: season.episodes.filter((episode) => !isPlaylistFileUrl(episode.streamUrl)),
        episodeCount: season.episodes.filter((episode) => !isPlaylistFileUrl(episode.streamUrl)).length,
      })),
    }))
    .filter((entry) => entry.seasons.some((season) => season.episodes.length > 0));

  return {
    channels,
    movies,
    series,
    categories: {
      live: parsed.categories.live.map((cat) =>
        cat.id === 'all' ? { ...cat, count: channels.length } : cat
      ),
      movie: parsed.categories.movie.map((cat) =>
        cat.id === 'all-movies' ? { ...cat, count: movies.length } : cat
      ),
      series: parsed.categories.series.map((cat) =>
        cat.id === 'all-series' ? { ...cat, count: series.length } : cat
      ),
    },
  };
};

export async function loadAndParseM3u(urls: string[], playlistId: string): Promise<ParsedM3uResult> {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  const chunks = await Promise.all(
    uniqueUrls.map(async (url) => {
      try {
        const text = await fetchM3uText(url);
        if (!looksLikeM3u(text)) {
          console.warn('M3U source did not contain playlist markers:', url);
          return '';
        }
        return text;
      } catch (error) {
        console.error('Failed to fetch M3U source:', url, error);
        return '';
      }
    })
  );

  let combined = chunks.filter(Boolean).join('\n');
  let parsed = parseM3uContent(combined, playlistId);
  const nestedUrls = collectNestedPlaylistUrls(parsed).slice(0, NESTED_PLAYLIST_LIMIT);
  const totalItems = parsed.channels.length + parsed.movies.length + parsed.series.length;

  if (nestedUrls.length > 0 && nestedUrls.length >= Math.max(1, Math.floor(totalItems * 0.5))) {
    const nestedChunks = await Promise.all(
      nestedUrls.map(async (url) => {
        try {
          return await fetchM3uText(url);
        } catch (error) {
          console.error('Failed to fetch nested M3U source:', url, error);
          return '';
        }
      })
    );
    combined = `${combined}\n${nestedChunks.filter(Boolean).join('\n')}`;
    parsed = parseM3uContent(combined, playlistId);
  }

  return dropPlaylistFileEntries(parsed);
}
