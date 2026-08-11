import { Channel, Movie, Series, Category } from '../types';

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

export function parseM3uContent(m3uText: string, playlistId: string): ParsedM3uResult {
  const lines = m3uText.split(/\r?\n/);
  
  const channels: Channel[] = [];
  const movies: Movie[] = [];
  const series: Series[] = [];

  const liveCategoriesMap = new Map<string, number>();
  const movieCategoriesMap = new Map<string, number>();
  const seriesCategoriesMap = new Map<string, number>();

  let currentExtInf: {
    name: string;
    logo: string;
    group: string;
    tvgId: string;
    tvgName: string;
  } | null = null;

  let channelNumberCounter = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    if (line.startsWith('#EXTINF:')) {
      const nameMatch = line.match(/,(.+)$/);
      const name = nameMatch ? nameMatch[1].trim() : `Channel ${channelNumberCounter}`;

      const logoMatch = line.match(/tvg-logo="([^"]+)"/i);
      const logo = logoMatch ? logoMatch[1] : '';

      const groupMatch = line.match(/group-title="([^"]+)"/i);
      const group = groupMatch ? groupMatch[1] : 'General';

      const tvgIdMatch = line.match(/tvg-id="([^"]+)"/i);
      const tvgId = tvgIdMatch ? tvgIdMatch[1] : '';

      const tvgNameMatch = line.match(/tvg-name="([^"]+)"/i);
      const tvgName = tvgNameMatch ? tvgNameMatch[1] : name;

      currentExtInf = {
        name,
        logo: logo || `https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&q=80`,
        group,
        tvgId,
        tvgName,
      };
    } else if (line && !line.startsWith('#') && currentExtInf) {
      const streamUrl = line;
      const lowerGroup = currentExtInf.group.toLowerCase();
      const lowerUrl = streamUrl.toLowerCase();

      const isMovie =
        lowerGroup.includes('movie') ||
        lowerGroup.includes('vod') ||
        lowerGroup.includes('films') ||
        lowerUrl.endsWith('.mp4') ||
        lowerUrl.endsWith('.mkv') ||
        lowerUrl.includes('/movie/');

      const isSeries =
        lowerGroup.includes('series') ||
        lowerGroup.includes('tv show') ||
        lowerUrl.includes('/series/') ||
        /s\d{1,2}\s?e\d{1,2}/i.test(currentExtInf.name);

      if (isMovie) {
        const catId = `mov-cat-${slugify(currentExtInf.group)}`;
        movieCategoriesMap.set(catId, (movieCategoriesMap.get(catId) || 0) + 1);

        movies.push({
          id: `${playlistId}-mov-${movies.length + 1}`,
          name: currentExtInf.name,
          categoryId: catId,
          categoryName: currentExtInf.group,
          poster: currentExtInf.logo,
          streamUrl,
          year: '2024',
          rating: '8.0',
          plot: `Movie from playlist: ${currentExtInf.name}`,
        });
      } else if (isSeries) {
        const catId = `ser-cat-${slugify(currentExtInf.group)}`;
        seriesCategoriesMap.set(catId, (seriesCategoriesMap.get(catId) || 0) + 1);

        series.push({
          id: `${playlistId}-ser-${series.length + 1}`,
          name: currentExtInf.name,
          categoryId: catId,
          categoryName: currentExtInf.group,
          cover: currentExtInf.logo,
          rating: '8.5',
          seasons: [
            {
              seasonNum: 1,
              name: 'Season 1',
              episodeCount: 1,
              episodes: [
                {
                  id: `${playlistId}-ep-${series.length + 1}-1`,
                  seriesId: `${playlistId}-ser-${series.length + 1}`,
                  seasonNum: 1,
                  episodeNum: 1,
                  title: currentExtInf.name,
                  streamUrl,
                  thumbnail: currentExtInf.logo,
                },
              ],
            },
          ],
        });
      } else {
        const catId = `live-cat-${slugify(currentExtInf.group)}`;
        liveCategoriesMap.set(catId, (liveCategoriesMap.get(catId) || 0) + 1);

        channels.push({
          id: `${playlistId}-ch-${channels.length + 1}`,
          num: channelNumberCounter++,
          name: currentExtInf.name,
          categoryId: catId,
          categoryName: currentExtInf.group,
          logo: currentExtInf.logo,
          streamUrl,
          streamType: streamUrl.includes('.m3u8') ? 'hls' : 'ts',
          epgChannelId: currentExtInf.tvgId || currentExtInf.tvgName,
        });
      }

      currentExtInf = null;
    }
  }

  // Format categories
  const liveCategories: Category[] = [
    { id: 'all', name: 'All Channels', type: 'live', count: channels.length },
    ...Array.from(liveCategoriesMap.entries()).map(([id, count]) => ({
      id,
      name: deslugify(id.replace('live-cat-', '')),
      type: 'live' as const,
      count,
    })),
  ];

  const movieCategories: Category[] = [
    { id: 'all-movies', name: 'All Movies', type: 'movie', count: movies.length },
    ...Array.from(movieCategoriesMap.entries()).map(([id, count]) => ({
      id,
      name: deslugify(id.replace('mov-cat-', '')),
      type: 'movie' as const,
      count,
    })),
  ];

  const seriesCategories: Category[] = [
    { id: 'all-series', name: 'All Series', type: 'series', count: series.length },
    ...Array.from(seriesCategoriesMap.entries()).map(([id, count]) => ({
      id,
      name: deslugify(id.replace('ser-cat-', '')),
      type: 'series' as const,
      count,
    })),
  ];

  return {
    channels,
    movies,
    series,
    categories: {
      live: liveCategories,
      movie: movieCategories,
      series: seriesCategories,
    },
  };
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'general';
}

function deslugify(slug: string): string {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}
