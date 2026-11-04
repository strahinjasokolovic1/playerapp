import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Search, X, Tv, Film, Clapperboard, Play } from 'lucide-react';
import { Channel, Movie, Playlist, Series } from '../types';
import { PosterImage } from './PosterImage';
import { isBackKey } from '../utils/tizen';
import { loadPlaylistLibrary, PlaylistLibrary } from '../utils/playlistLibrary';
import { isChannelDead, isHealthCheckPending, requestHealthCheck, useHealthVersion } from '../utils/channelHealth';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface SearchModalProps {
  playlists: Playlist[];
  activePlaylistId: string;
  /** Content already loaded for the active playlist (used directly instead of reloading it). */
  activeLibrary: PlaylistLibrary;
  /** Hide (and check) offline channels from M3U playlists. */
  hideOfflineChannels?: boolean;
  /** Hidden behind the player: keeps the query and results for when the player closes. */
  suspended?: boolean;
  onClose: () => void;
  onPlayChannel: (channel: Channel, playlistId: string) => void;
  onPlayMovie: (movie: Movie, playlistId: string) => void;
  onSelectSeries: (series: Series, playlistId: string) => void;
}

type Tagged<T> = { item: T; playlistId: string; playlistName: string };

const MAX_PER_SECTION = 30;

export const SearchModal: React.FC<SearchModalProps> = ({
  playlists,
  activePlaylistId,
  activeLibrary,
  hideOfflineChannels = true,
  suspended = false,
  onClose,
  onPlayChannel,
  onPlayMovie,
  onSelectSeries,
}) => {
  const [query, setQuery] = useState('');
  const [libraries, setLibraries] = useState<Record<string, PlaylistLibrary>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});

  // The results are re-created when the dialog comes back, so put the scroll position back too.
  const resultsRef = useRef<HTMLDivElement | null>(null);
  const savedScrollTop = useRef(0);
  const attachResults = useCallback((el: HTMLDivElement | null) => {
    resultsRef.current = el;
    if (el && savedScrollTop.current) {
      el.scrollTop = savedScrollTop.current;
      savedScrollTop.current = 0;
    }
  }, []);

  useEffect(() => {
    if (suspended) return;
    const handleTvBack = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleTvBack);
    return () => window.removeEventListener('keydown', handleTvBack);
  }, [onClose, suspended]);

  // Load every other playlist in the background (cached for 30 min).
  useEffect(() => {
    let cancelled = false;
    for (const pl of playlists) {
      if (pl.id === activePlaylistId) continue;
      loadPlaylistLibrary(pl)
        .then((lib) => {
          if (!cancelled) setLibraries((prev) => ({ ...prev, [pl.id]: lib }));
        })
        .catch(() => {
          if (!cancelled) setFailed((prev) => ({ ...prev, [pl.id]: true }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [playlists, activePlaylistId]);

  const otherPlaylistCount = playlists.filter((p) => p.id !== activePlaylistId).length;
  const loadedCount = Object.keys(libraries).length + Object.keys(failed).length;
  const stillLoading = loadedCount < otherPlaylistCount;

  // Active playlist first, then the rest in their list order.
  const sources = useMemo(() => {
    const ordered = [
      ...playlists.filter((p) => p.id === activePlaylistId),
      ...playlists.filter((p) => p.id !== activePlaylistId),
    ];
    return ordered
      .map((pl) => ({ pl, lib: pl.id === activePlaylistId ? activeLibrary : libraries[pl.id] }))
      .filter((entry): entry is { pl: Playlist; lib: PlaylistLibrary } => Boolean(entry.lib));
  }, [playlists, activePlaylistId, activeLibrary, libraries]);

  const q = query.trim().toLowerCase();
  const healthVersion = useHealthVersion();

  const collect = <T extends { name: string }>(
    pick: (lib: PlaylistLibrary) => T[],
    dedupeKey: (item: T) => string,
    skip?: (item: T) => boolean
  ): Tagged<T>[] => {
    if (q.length < 2) return [];
    const seen = new Set<string>();
    const res: Tagged<T>[] = [];
    for (const { pl, lib } of sources) {
      for (const item of pick(lib)) {
        if (!item.name.toLowerCase().includes(q)) continue;
        if (skip?.(item)) continue;
        const key = dedupeKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
        res.push({ item, playlistId: pl.id, playlistName: pl.name });
        if (res.length >= MAX_PER_SECTION) return res;
      }
    }
    return res;
  };

  const matchingChannels = useMemo(
    () =>
      collect(
        (lib) => lib.channels,
        (c) => c.streamUrl || c.id,
        (c) => hideOfflineChannels && isChannelDead(c.streamUrl)
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, sources, hideOfflineChannels, healthVersion]
  );

  // Check the channels shown in the results (M3U only – never probe paid Xtream lines).
  const m3uPlaylistIds = useMemo(
    () => new Set(playlists.filter((p) => p.type === 'm3u').map((p) => p.id)),
    [playlists]
  );
  useEffect(() => {
    if (!hideOfflineChannels) return;
    requestHealthCheck(
      matchingChannels.filter((r) => m3uPlaylistIds.has(r.playlistId)).map((r) => r.item.streamUrl)
    );
  }, [matchingChannels, m3uPlaylistIds, hideOfflineChannels]);

  // M3U channels stay out of the list until checked, so a dead one can't be picked in the meantime.
  const isUnchecked = (r: Tagged<Channel>) =>
    hideOfflineChannels && m3uPlaylistIds.has(r.playlistId) && isHealthCheckPending(r.item.streamUrl);
  const shownChannels = matchingChannels.filter((r) => !isUnchecked(r));
  const checkingCount = matchingChannels.length - shownChannels.length;

  const matchingMovies = useMemo(
    () => collect((lib) => lib.movies, (m) => m.streamUrl || m.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, sources]
  );
  const matchingSeries = useMemo(
    () => collect((lib) => lib.series, (s) => `${s.name.toLowerCase()}|${s.id}`),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, sources]
  );

  const totalResults = shownChannels.length + matchingMovies.length + matchingSeries.length;

  return (
    <Dialog open={!suspended} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="max-w-2xl overflow-hidden rounded-2xl bg-card p-0">
        <DialogTitle className="sr-only">Search your library</DialogTitle>
        {/* Search Bar Input Header */}
        <div className="p-4 border-b border-white/20 flex items-center gap-3">
          <Search className="w-5 h-5 text-white shrink-0" />
          <Input
            type="text"
            autoFocus
            placeholder="Search all playlists..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full border-0 bg-transparent focus-visible:ring-0"
          />
          <button onClick={onClose} className="p-2 rounded-xl border border-white/20 text-white/60 hover:text-white transition shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {stillLoading && (
          <div className="px-4 py-2 border-b border-white/10 text-[11px] text-white/50 flex items-center gap-1.5" role="status">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/60" />
            Loading playlists for search… {loadedCount}/{otherPlaylistCount}
          </div>
        )}

        {checkingCount > 0 && (
          <div className="px-4 py-2 border-b border-white/10 text-[11px] text-white/50 flex items-center gap-1.5" role="status">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/60" />
            Checking {checkingCount} {checkingCount === 1 ? 'channel' : 'channels'}…
          </div>
        )}

        {/* Results Body */}
        <div ref={attachResults} className="p-6 max-h-[70vh] overflow-y-auto space-y-6">
          {!query || query.trim().length < 2 ? (
            <div className="text-center py-12 text-white/50 text-xs">
              Start typing to search across all {playlists.length} playlists.
            </div>
          ) : totalResults === 0 && checkingCount > 0 ? (
            <div className="text-center py-12 text-white/50 text-xs">Checking which channels are online…</div>
          ) : totalResults === 0 ? (
            <div className="text-center py-12 text-white/60 text-xs">
              No content matching "<span className="text-white font-semibold">{query}</span>"
            </div>
          ) : (
            <>
              {/* Channels */}
              {shownChannels.length > 0 && (
                <div>
                  <h4 className="text-xs font-medium uppercase text-white/60 tracking-wider mb-2 flex items-center gap-1.5">
                    <Tv className="w-4 h-4" /> Live Channels ({shownChannels.length})
                  </h4>
                  <div className="space-y-1.5">
                    {shownChannels.map(({ item: ch, playlistId, playlistName }) => (
                      <div
                        key={`${playlistId}:${ch.id}`}
                        onClick={() => {
                          savedScrollTop.current = resultsRef.current?.scrollTop ?? 0;
                          onPlayChannel(ch, playlistId);
                        }}
                        className="p-2.5 rounded-2xl bg-transparent border border-white/20 hover:border-white text-white flex items-center justify-between cursor-pointer transition"
                      >
                        <div className="flex items-center gap-3">
                          <img src={ch.logo} alt="" className="w-8 h-8 object-contain rounded-xl bg-black/60 p-1" />
                          <div>
                            <div className="font-semibold text-xs">{ch.name}</div>
                            <div className="text-[11px] text-white/60">
                              {ch.categoryName} · <span className="text-white/45">{playlistName}</span>
                            </div>
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-white fill-current" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Movies */}
              {matchingMovies.length > 0 && (
                <div>
                  <h4 className="text-xs font-medium uppercase text-white/60 tracking-wider mb-2 flex items-center gap-1.5">
                    <Film className="w-4 h-4" /> Movies ({matchingMovies.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {matchingMovies.map(({ item: m, playlistId, playlistName }) => (
                      <div
                        key={`${playlistId}:${m.id}`}
                        onClick={() => {
                          onClose();
                          onPlayMovie(m, playlistId);
                        }}
                        className="p-2.5 rounded-2xl bg-transparent border border-white/20 hover:border-white text-white cursor-pointer transition text-xs flex flex-col justify-between"
                      >
                        <div className="w-full aspect-[2/3] min-h-[120px] rounded-xl overflow-hidden mb-1.5 shrink-0 bg-black">
                          <PosterImage src={m.poster} title={m.name} type="movie" />
                        </div>
                        <div className="font-semibold truncate">{m.name}</div>
                        <div className="text-[11px] text-white/60 truncate">{[m.year, playlistName].filter(Boolean).join(' · ')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Series */}
              {matchingSeries.length > 0 && (
                <div>
                  <h4 className="text-xs font-medium uppercase text-white/60 tracking-wider mb-2 flex items-center gap-1.5">
                    <Clapperboard className="w-4 h-4" /> TV Series ({matchingSeries.length})
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {matchingSeries.map(({ item: s, playlistId, playlistName }) => (
                      <div
                        key={`${playlistId}:${s.id}`}
                        onClick={() => {
                          onClose();
                          onSelectSeries(s, playlistId);
                        }}
                        className="p-2.5 rounded-2xl bg-transparent border border-white/20 hover:border-white text-white cursor-pointer transition text-xs flex flex-col justify-between"
                      >
                        <div className="w-full aspect-[2/3] min-h-[120px] rounded-xl overflow-hidden mb-1.5 shrink-0 bg-black">
                          <PosterImage src={s.cover} title={s.name} type="series" />
                        </div>
                        <div className="font-semibold truncate">{s.name}</div>
                        <div className="text-[11px] text-white/60 truncate">{[s.year, playlistName].filter(Boolean).join(' · ')}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
