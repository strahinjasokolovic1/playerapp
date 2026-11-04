import React, { useState, useMemo, useEffect } from 'react';
import { Search, X, Tv, Film, Clapperboard, Play } from 'lucide-react';
import { Channel, Movie, Series } from '../types';
import { PosterImage } from './PosterImage';
import { isBackKey } from '../utils/tizen';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';

interface SearchModalProps {
  channels: Channel[];
  movies: Movie[];
  seriesList: Series[];
  onClose: () => void;
  onPlayChannel: (channel: Channel) => void;
  onPlayMovie: (movie: Movie) => void;
  onSelectSeries: (series: Series) => void;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  channels,
  movies,
  seriesList,
  onClose,
  onPlayChannel,
  onPlayMovie,
  onSelectSeries,
}) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const handleTvBack = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleTvBack);
    return () => window.removeEventListener('keydown', handleTvBack);
  }, [onClose]);

  const matchingChannels = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const res: Channel[] = [];
    for (let i = 0; i < channels.length; i++) {
      if (channels[i].name.toLowerCase().includes(q)) {
        res.push(channels[i]);
        if (res.length >= 6) break;
      }
    }
    return res;
  }, [query, channels]);

  const matchingMovies = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const res: Movie[] = [];
    for (let i = 0; i < movies.length; i++) {
      if (movies[i].name.toLowerCase().includes(q)) {
        res.push(movies[i]);
        if (res.length >= 6) break;
      }
    }
    return res;
  }, [query, movies]);

  const matchingSeries = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    const res: Series[] = [];
    for (let i = 0; i < seriesList.length; i++) {
      if (seriesList[i].name.toLowerCase().includes(q)) {
        res.push(seriesList[i]);
        if (res.length >= 6) break;
      }
    }
    return res;
  }, [query, seriesList]);

  const totalResults = matchingChannels.length + matchingMovies.length + matchingSeries.length;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="max-w-2xl overflow-hidden rounded-2xl bg-card p-0">
        <DialogTitle className="sr-only">Search your library</DialogTitle>
        {/* Search Bar Input Header */}
        <div className="p-4 border-b border-white/20 flex items-center gap-3">
          <Search className="w-5 h-5 text-white shrink-0" />
          <Input
            type="text"
            autoFocus
            placeholder="Search..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full border-0 bg-transparent focus-visible:ring-0"
          />
          <button onClick={onClose} className="p-2 rounded-xl border border-white/20 text-white/60 hover:text-white transition shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-6">
          {!query || query.trim().length < 2 ? (
            <div className="text-center py-12 text-white/50 text-xs">
              Start typing to search.
            </div>
          ) : totalResults === 0 ? (
            <div className="text-center py-12 text-white/60 text-xs">
              No content matching "<span className="text-white font-semibold">{query}</span>"
            </div>
          ) : (
            <>
              {/* Channels */}
              {matchingChannels.length > 0 && (
                <div>
                  <h4 className="text-xs font-medium uppercase text-white/60 tracking-wider mb-2 flex items-center gap-1.5">
                    <Tv className="w-4 h-4" /> Live Channels ({matchingChannels.length})
                  </h4>
                  <div className="space-y-1.5">
                    {matchingChannels.map((ch) => (
                      <div
                        key={ch.id}
                        onClick={() => {
                          onClose();
                          onPlayChannel(ch);
                        }}
                        className="p-2.5 rounded-2xl bg-transparent border border-white/20 hover:border-white text-white flex items-center justify-between cursor-pointer transition"
                      >
                        <div className="flex items-center gap-3">
                          <img src={ch.logo} alt="" className="w-8 h-8 object-contain rounded-xl bg-black/60 p-1" />
                          <div>
                            <div className="font-semibold text-xs">{ch.name}</div>
                            <div className="text-[11px] text-white/60">{ch.categoryName}</div>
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
                  <div className="grid grid-cols-3 gap-3">
                    {matchingMovies.map((m) => (
                      <div
                        key={m.id}
                        onClick={() => {
                          onClose();
                          onPlayMovie(m);
                        }}
                        className="p-2.5 rounded-2xl bg-transparent border border-white/20 hover:border-white text-white cursor-pointer transition text-xs flex flex-col justify-between"
                      >
                        <div className="w-full aspect-[2/3] min-h-[120px] rounded-xl overflow-hidden mb-1.5 shrink-0 bg-black">
                          <PosterImage src={m.poster} title={m.name} type="movie" />
                        </div>
                        <div className="font-semibold truncate">{m.name}</div>
                        <div className="text-[11px] text-white/60">{m.year}</div>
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
                  <div className="grid grid-cols-3 gap-3">
                    {matchingSeries.map((s) => (
                      <div
                        key={s.id}
                        onClick={() => {
                          onClose();
                          onSelectSeries(s);
                        }}
                        className="p-2.5 rounded-2xl bg-transparent border border-white/20 hover:border-white text-white cursor-pointer transition text-xs flex flex-col justify-between"
                      >
                        <div className="w-full aspect-[2/3] min-h-[120px] rounded-xl overflow-hidden mb-1.5 shrink-0 bg-black">
                          <PosterImage src={s.cover} title={s.name} type="series" />
                        </div>
                        <div className="font-semibold truncate">{s.name}</div>
                        <div className="text-[11px] text-white/60">{s.year}</div>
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
