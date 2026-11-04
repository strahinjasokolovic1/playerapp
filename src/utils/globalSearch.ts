import { Channel, Movie, Playlist, Series } from '../types';
import { isChannelDead, isHealthCheckPending, requestHealthCheck } from './channelHealth';
import { loadPlaylistLibrary, PlaylistLibrary } from './playlistLibrary';

// Search across every playlist. Used by the phone remote: it runs on the *main* device,
// so "offline" means offline / not playable on that device (e.g. HEVC on a laptop that decodes it).

export type SearchKind = 'live' | 'movie' | 'series';

export interface GlobalSearchHit {
  kind: SearchKind;
  id: string;
  playlistId: string;
  name: string;
  meta?: string;
}

interface SearchOptions {
  playlists: Playlist[];
  activePlaylistId: string;
  activeLibrary: PlaylistLibrary;
  query: string;
  hideOffline: boolean;
  perKindLimit?: number;
  /** Called with intermediate results while other playlists are still loading / being checked. */
  onPartial?: (hits: GlobalSearchHit[]) => void;
  isCancelled?: () => boolean;
}

const LIBRARY_WAIT_MS = 20000;
const HEALTH_CHECK_ROUNDS = 3;

const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T) =>
  Promise.race([promise, new Promise<T>((resolve) => window.setTimeout(() => resolve(fallback), ms))]);

export async function searchAllPlaylists(opts: SearchOptions): Promise<GlobalSearchHit[]> {
  const q = opts.query.trim().toLowerCase();
  if (q.length < 2) return [];
  const limit = opts.perKindLimit ?? 15;
  const m3uIds = new Set(opts.playlists.filter((p) => p.type === 'm3u').map((p) => p.id));
  const ordered = [
    ...opts.playlists.filter((p) => p.id === opts.activePlaylistId),
    ...opts.playlists.filter((p) => p.id !== opts.activePlaylistId),
  ];
  const libraries = new Map<string, PlaylistLibrary>([[opts.activePlaylistId, opts.activeLibrary]]);

  // M3U channels only reach the results once they are checked, so a dead one can't be picked meanwhile.
  const compute = (includeUnchecked = false): GlobalSearchHit[] => {
    const hits: GlobalSearchHit[] = [];
    const seen = new Set<string>();
    const counts: Record<SearchKind, number> = { live: 0, movie: 0, series: 0 };
    const add = (kind: SearchKind, pl: Playlist, item: Channel | Movie | Series, key: string, meta: string) => {
      if (counts[kind] >= limit || seen.has(`${kind}|${key}`)) return;
      seen.add(`${kind}|${key}`);
      counts[kind] += 1;
      hits.push({ kind, id: item.id, playlistId: pl.id, name: item.name, meta: [meta, pl.name].filter(Boolean).join(' · ') });
    };
    for (const pl of ordered) {
      const lib = libraries.get(pl.id);
      if (!lib) continue;
      for (const ch of lib.channels) {
        if (counts.live >= limit) break;
        if (!ch.name.toLowerCase().includes(q)) continue;
        if (opts.hideOffline && isChannelDead(ch.streamUrl)) continue;
        if (opts.hideOffline && !includeUnchecked && m3uIds.has(pl.id) && isHealthCheckPending(ch.streamUrl)) continue;
        add('live', pl, ch, ch.streamUrl || ch.id, ch.categoryName);
      }
      for (const m of lib.movies) {
        if (counts.movie >= limit) break;
        if (m.name.toLowerCase().includes(q)) add('movie', pl, m, m.streamUrl || m.id, String(m.year || ''));
      }
      for (const s of lib.series) {
        if (counts.series >= limit) break;
        if (s.name.toLowerCase().includes(q)) add('series', pl, s, `${s.name.toLowerCase()}|${s.id}`, String(s.year || ''));
      }
    }
    return hits;
  };

  opts.onPartial?.(compute());

  await withTimeout(
    Promise.allSettled(
      ordered
        .filter((pl) => pl.id !== opts.activePlaylistId)
        .map((pl) => loadPlaylistLibrary(pl).then((lib) => libraries.set(pl.id, lib)))
    ),
    LIBRARY_WAIT_MS,
    []
  );
  if (opts.isCancelled?.()) return [];

  if (!opts.hideOffline) return compute();
  opts.onPartial?.(compute());

  // Check the live hits from M3U playlists (never probe paid Xtream lines). Several rounds: hiding
  // dead channels can pull new, unchecked ones into the result list.
  for (let round = 0; round < HEALTH_CHECK_ROUNDS; round += 1) {
    const hits = compute(true);
    const urls: string[] = [];
    for (const hit of hits) {
      if (hit.kind !== 'live' || !m3uIds.has(hit.playlistId)) continue;
      const ch = libraries.get(hit.playlistId)?.channels.find((c) => c.id === hit.id);
      if (ch) urls.push(ch.streamUrl);
    }
    if (urls.length === 0) break;
    await requestHealthCheck(urls);
    if (opts.isCancelled?.()) return [];
    opts.onPartial?.(compute());
  }
  return compute();
}

export async function resolveSearchHit(
  hit: Pick<GlobalSearchHit, 'kind' | 'id' | 'playlistId'>,
  playlists: Playlist[],
  activePlaylistId: string,
  activeLibrary: PlaylistLibrary
): Promise<Channel | Movie | Series | null> {
  let lib: PlaylistLibrary | null = null;
  if (!hit.playlistId || hit.playlistId === activePlaylistId) lib = activeLibrary;
  else {
    const pl = playlists.find((p) => p.id === hit.playlistId);
    if (pl) lib = await loadPlaylistLibrary(pl).catch(() => null);
  }
  if (!lib) return null;
  const list = hit.kind === 'live' ? lib.channels : hit.kind === 'movie' ? lib.movies : lib.series;
  return (list as Array<Channel | Movie | Series>).find((item) => item.id === hit.id) || null;
}
