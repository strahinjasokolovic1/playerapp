import { Channel, Movie, Playlist, Series } from '../types';
import { loadAndParseM3u } from './m3uLoader';
import { XtreamClient } from './xtreamClient';
import { DEMO_CHANNELS, DEMO_MOVIES, DEMO_SERIES } from '../data/demoPlaylist';

// Loads (and caches in memory) the content of any playlist, so search can cover all of them
// without switching the active playlist.

export interface PlaylistLibrary {
  channels: Channel[];
  movies: Movie[];
  series: Series[];
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; key: string; promise: Promise<PlaylistLibrary> }>();

const cacheKeyFor = (playlist: Playlist) =>
  JSON.stringify([playlist.type, playlist.m3uUrl, playlist.m3uUrls, playlist.credentials?.serverUrl, playlist.credentials?.username]);

async function fetchLibrary(playlist: Playlist): Promise<PlaylistLibrary> {
  if (playlist.type === 'demo') {
    return { channels: DEMO_CHANNELS, movies: DEMO_MOVIES, series: DEMO_SERIES };
  }

  if (playlist.type === 'm3u' && (playlist.m3uUrl || playlist.m3uUrls?.length)) {
    const sourceUrls = playlist.m3uUrls?.length ? playlist.m3uUrls : [playlist.m3uUrl!];
    const parsed = await loadAndParseM3u(sourceUrls, playlist.id);
    return { channels: parsed.channels, movies: parsed.movies, series: parsed.series };
  }

  if (playlist.type === 'xtream' && playlist.credentials) {
    const client = new XtreamClient(playlist.credentials);
    const [live, vod, series] = await Promise.allSettled([
      client.getLiveStreams(),
      client.getVodStreams(),
      client.getSeriesList(),
    ]);
    return {
      channels: live.status === 'fulfilled' ? live.value : [],
      movies: vod.status === 'fulfilled' ? vod.value : [],
      series: series.status === 'fulfilled' ? series.value : [],
    };
  }

  return { channels: [], movies: [], series: [] };
}

export function loadPlaylistLibrary(playlist: Playlist): Promise<PlaylistLibrary> {
  const key = cacheKeyFor(playlist);
  const hit = cache.get(playlist.id);
  if (hit && hit.key === key && Date.now() - hit.at < CACHE_TTL_MS) return hit.promise;

  const promise = fetchLibrary(playlist).catch((err) => {
    cache.delete(playlist.id); // allow retry next time
    throw err;
  });
  cache.set(playlist.id, { at: Date.now(), key, promise });
  return promise;
}
