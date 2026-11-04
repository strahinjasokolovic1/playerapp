import { Channel, Movie, Series, Category, Episode } from '../types';
import { pickMediaTitle, stripEpisodeSuffix } from './mediaTitle';

export interface ParsedM3uResult {
  channels: Channel[];
  movies: Movie[];
  series: Series[];
  categories: {
    live: Category[];
    movie: Category[];
    series: Category[];
  };
}

const readAttr = (line: string, key: string): string => {
  const quoted = line.match(new RegExp(`${key}="([^"]*)"`, 'i'));
  if (quoted?.[1]) return quoted[1].trim();
  const unquoted = line.match(new RegExp(`${key}=([^,\\s]+)`, 'i'));
  return unquoted?.[1]?.trim() || '';
};

// The display title follows the first comma that is *outside* quoted attributes
// (attributes such as http-user-agent="Mozilla/5.0 (..., like Gecko)" contain commas).
const readExtInfTitle = (line: string): string => {
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === ',' && !inQuotes) return line.slice(i + 1).trim();
  }
  return '';
};

const isMovieEntry = (group: string, url: string, name: string) => {
  const haystack = `${group} ${url} ${name}`.toLowerCase();
  return (
    haystack.includes('movie') ||
    haystack.includes('vod') ||
    haystack.includes('film') ||
    haystack.includes('/movie/') ||
    /\.(mp4|mkv|avi)(\?|$)/i.test(url)
  );
};

const isSeriesEntry = (group: string, url: string, name: string) => {
  const haystack = `${group} ${url} ${name}`.toLowerCase();
  return (
    haystack.includes('series') ||
    haystack.includes('tv show') ||
    haystack.includes('shows') ||
    haystack.includes('/series/') ||
    /s\d{1,2}\s?e\d{1,2}/i.test(name) ||
    /s\d{1,2}e\d{1,2}/i.test(url)
  );
};

export function parseM3uContent(m3uText: string, playlistId: string): ParsedM3uResult {
  const lines = m3uText.split(/\r?\n/);
  const channels: Channel[] = [];
  const movies: Movie[] = [];
  const seriesByKey = new Map<string, Series>();

  const liveCategoriesMap = new Map<string, { name: string; count: number }>();
  const movieCategoriesMap = new Map<string, { name: string; count: number }>();
  const seriesCategoriesMap = new Map<string, { name: string; count: number }>();

  let currentExtInf: {
    name: string;
    logo: string;
    group: string;
    tvgId: string;
    tvgName: string;
  } | null = null;
  let channelNumber = 1;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('#EXTINF:')) {
      const commaTitle = readExtInfTitle(line);
      const tvgName = readAttr(line, 'tvg-name');
      const name = pickMediaTitle(commaTitle, tvgName, readAttr(line, 'tvg-id')) || `Channel ${channelNumber}`;
      currentExtInf = {
        name,
        logo: readAttr(line, 'tvg-logo') || readAttr(line, 'logo'),
        group: readAttr(line, 'group-title') || 'General',
        tvgId: readAttr(line, 'tvg-id'),
        tvgName,
      };
    } else if (line && !line.startsWith('#') && currentExtInf) {
      const streamUrl = line;
      const title = pickMediaTitle(currentExtInf.name, currentExtInf.tvgName) || `Channel ${channelNumber}`;
      const group = currentExtInf.group || 'General';
      const logo = currentExtInf.logo;

      if (isMovieEntry(group, streamUrl, title) && !isSeriesEntry(group, streamUrl, title)) {
        const catId = `mov-cat-${slugify(group)}`;
        const entry = movieCategoriesMap.get(catId) || { name: group, count: 0 };
        entry.count += 1;
        movieCategoriesMap.set(catId, entry);
        movies.push({
          id: `${playlistId}-mov-${movies.length + 1}`,
          name: title,
          categoryId: catId,
          categoryName: group,
          poster: logo,
          streamUrl,
          year: '',
          rating: '',
          plot: title,
        });
      } else if (isSeriesEntry(group, streamUrl, title)) {
        const catId = `ser-cat-${slugify(group)}`;
        const seriesName = stripEpisodeSuffix(title) || title;
        const key = `${catId}::${seriesName.toLowerCase()}`;
        const episodeMatch = title.match(/s(\d{1,2})\s?e(\d{1,2})/i);
        const seasonNum = episodeMatch ? Number(episodeMatch[1]) : 1;
        const episodeNum = episodeMatch ? Number(episodeMatch[2]) : 1;

        let series = seriesByKey.get(key);
        if (!series) {
          const entry = seriesCategoriesMap.get(catId) || { name: group, count: 0 };
          entry.count += 1;
          seriesCategoriesMap.set(catId, entry);
          series = {
            id: `${playlistId}-ser-${seriesByKey.size + 1}`,
            name: seriesName,
            categoryId: catId,
            categoryName: group,
            cover: logo,
            rating: '',
            seasons: [],
          };
          seriesByKey.set(key, series);
        }

        let season = series.seasons.find((item) => item.seasonNum === seasonNum);
        if (!season) {
          season = {
            seasonNum,
            name: `Season ${seasonNum}`,
            episodeCount: 0,
            episodes: [],
          };
          series.seasons.push(season);
        }

        const episode: Episode = {
          id: `${series.id}-s${seasonNum}-e${episodeNum}-${season.episodes.length + 1}`,
          seriesId: series.id,
          seasonNum,
          episodeNum,
          title,
          streamUrl,
          thumbnail: logo,
        };
        season.episodes.push(episode);
        season.episodeCount = season.episodes.length;
      } else {
        const catId = `live-cat-${slugify(group)}`;
        const entry = liveCategoriesMap.get(catId) || { name: group, count: 0 };
        entry.count += 1;
        liveCategoriesMap.set(catId, entry);
        channels.push({
          id: `${playlistId}-ch-${channels.length + 1}`,
          num: channelNumber++,
          name: title,
          categoryId: catId,
          categoryName: group,
          logo,
          streamUrl,
          streamType: streamUrl.includes('.m3u8') ? 'hls' : 'ts',
          epgChannelId: currentExtInf.tvgId || currentExtInf.tvgName,
        });
      }

      currentExtInf = null;
    }
  }

  const series = Array.from(seriesByKey.values()).map((entry) => ({
    ...entry,
    seasons: entry.seasons.sort((a, b) => a.seasonNum - b.seasonNum),
  }));

  return {
    channels,
    movies,
    series,
    categories: {
      live: [
        { id: 'all', name: 'All Channels', type: 'live', count: channels.length },
        ...Array.from(liveCategoriesMap.entries()).map(([id, meta]) => ({
          id,
          name: meta.name,
          type: 'live' as const,
          count: meta.count,
        })),
      ],
      movie: [
        { id: 'all-movies', name: 'All Movies', type: 'movie', count: movies.length },
        ...Array.from(movieCategoriesMap.entries()).map(([id, meta]) => ({
          id,
          name: meta.name,
          type: 'movie' as const,
          count: meta.count,
        })),
      ],
      series: [
        { id: 'all-series', name: 'All Series', type: 'series', count: series.length },
        ...Array.from(seriesCategoriesMap.entries()).map(([id, meta]) => ({
          id,
          name: meta.name,
          type: 'series' as const,
          count: meta.count,
        })),
      ],
    },
  };
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'general'
  );
}
