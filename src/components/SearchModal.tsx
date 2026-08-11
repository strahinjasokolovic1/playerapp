import React, { useState, useMemo, useEffect } from 'react';
import { Search, X, Tv, Film, Clapperboard, Play, ChevronLeft } from 'lucide-react';
import { Channel, Movie, Series } from '../types';
import { PosterImage } from './PosterImage';
import { isBackKey } from '../utils/tizen';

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
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-start justify-center pt-20 p-4 select-none">
      <div className="bg-[#0a0b14] border border-white/10 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl relative flex flex-col">
        {/* Search Bar Input Header */}
        <div className="p-4 border-b border-white/10 flex items-center gap-3">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white font-bold text-xs transition shrink-0 focus:ring-4 focus:ring-blue-500"
            title="Nazad (TV Back / Esc)"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <Search className="w-5 h-5 text-blue-400 shrink-0" />
          <input
            type="text"
            autoFocus
            placeholder="Type at least 2 characters to search..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full bg-transparent text-white placeholder-gray-500 font-medium text-sm outline-none"
          />
          <button onClick={onClose} className="p-2 rounded-full bg-black/80 border border-white/10 text-gray-400 hover:text-white transition shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-6 scrollbar-thin scrollbar-thumb-white/10">
          {!query || query.trim().length < 2 ? (
            <div className="text-center py-12 text-gray-500 text-xs">
              Type at least 2 characters above to search across channels, movies, and TV shows.
            </div>
          ) : totalResults === 0 ? (
            <div className="text-center py-12 text-gray-400 text-xs">
              No content matching "<span className="text-white font-bold">{query}</span>"
            </div>
          ) : (
            <>
              {/* Channels */}
              {matchingChannels.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-blue-400 tracking-wider mb-2 flex items-center gap-1.5">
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
                        className="p-2.5 rounded-2xl bg-white/5 border border-white/10 hover:border-blue-500/50 text-white flex items-center justify-between cursor-pointer transition"
                      >
                        <div className="flex items-center gap-3">
                          <img src={ch.logo} alt="" className="w-8 h-8 object-contain rounded-xl bg-black/60 p-1" />
                          <div>
                            <div className="font-bold text-xs">{ch.name}</div>
                            <div className="text-[10px] text-gray-400">{ch.categoryName}</div>
                          </div>
                        </div>
                        <Play className="w-4 h-4 text-blue-400 fill-blue-400" />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Movies */}
              {matchingMovies.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-amber-400 tracking-wider mb-2 flex items-center gap-1.5">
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
                        className="p-2.5 rounded-2xl bg-white/5 border border-white/10 hover:border-amber-500/50 text-white cursor-pointer transition text-xs flex flex-col justify-between"
                      >
                        <div className="w-full aspect-[2/3] min-h-[120px] rounded-xl overflow-hidden mb-1.5 shrink-0 bg-slate-900">
                          <PosterImage src={m.poster} title={m.name} type="movie" />
                        </div>
                        <div className="font-bold truncate">{m.name}</div>
                        <div className="text-[10px] text-gray-400">{m.year}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Series */}
              {matchingSeries.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase text-blue-400 tracking-wider mb-2 flex items-center gap-1.5">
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
                        className="p-2.5 rounded-2xl bg-white/5 border border-white/10 hover:border-blue-500/50 text-white cursor-pointer transition text-xs flex flex-col justify-between"
                      >
                        <div className="w-full aspect-[2/3] min-h-[120px] rounded-xl overflow-hidden mb-1.5 shrink-0 bg-slate-900">
                          <PosterImage src={s.cover} title={s.name} type="series" />
                        </div>
                        <div className="font-bold truncate">{s.name}</div>
                        <div className="text-[10px] text-gray-400">{s.year}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
