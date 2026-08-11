import React, { useState } from 'react';
import { Star, Tv, Film, Clapperboard, Play } from 'lucide-react';
import { Channel, Movie, Series } from '../types';
import { PosterImage } from './PosterImage';

interface FavoritesViewProps {
  favoriteChannels: Channel[];
  favoriteMovies: Movie[];
  favoriteSeries: Series[];
  onPlayChannel: (channel: Channel) => void;
  onPlayMovie: (movie: Movie) => void;
  onSelectSeries?: (series: Series) => void;
  onToggleFavorite: (id: string) => void;
}

export const FavoritesView: React.FC<FavoritesViewProps> = ({
  favoriteChannels,
  favoriteMovies,
  favoriteSeries,
  onPlayChannel,
  onPlayMovie,
  onSelectSeries,
  onToggleFavorite,
}) => {
  const [tab, setTab] = useState<'all' | 'live' | 'movies' | 'series'>('all');

  const totalCount = favoriteChannels.length + favoriteMovies.length + favoriteSeries.length;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-6">
      {/* Header */}
      <div className="flex items-center justify-between bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-400">
            <Star className="w-6 h-6 fill-amber-400" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Favorites & Bookmarks</h2>
            <p className="text-xs text-gray-400 mt-0.5">{totalCount} bookmarked items across channels, movies, and series</p>
          </div>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-2 p-1 bg-white/5 border border-white/10 rounded-xl text-xs font-medium">
          <button
            onClick={() => setTab('all')}
            className={`px-3 py-1.5 rounded-lg transition ${tab === 'all' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-gray-400 hover:text-white'}`}
          >
            All ({totalCount})
          </button>
          <button
            onClick={() => setTab('live')}
            className={`px-3 py-1.5 rounded-lg transition ${tab === 'live' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-gray-400 hover:text-white'}`}
          >
            Live ({favoriteChannels.length})
          </button>
          <button
            onClick={() => setTab('movies')}
            className={`px-3 py-1.5 rounded-lg transition ${tab === 'movies' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-gray-400 hover:text-white'}`}
          >
            Movies ({favoriteMovies.length})
          </button>
          <button
            onClick={() => setTab('series')}
            className={`px-3 py-1.5 rounded-lg transition ${tab === 'series' ? 'bg-amber-500 text-slate-950 font-bold' : 'text-gray-400 hover:text-white'}`}
          >
            Series ({favoriteSeries.length})
          </button>
        </div>
      </div>

      {totalCount === 0 ? (
        <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Star className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-lg font-bold text-gray-300">No favorites bookmarked yet</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">
            Click the star icon on any channel, movie, or series to bookmark it here for quick access.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-6 pr-1 scrollbar-thin scrollbar-thumb-white/10">
          {/* Favorite Channels */}
          {(tab === 'all' || tab === 'live') && favoriteChannels.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Tv className="w-4 h-4" /> Live Channels
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {favoriteChannels.map((ch) => (
                  <div
                    key={ch.id}
                    onClick={() => onPlayChannel(ch)}
                    className="bg-[#1a1c2a] border border-white/5 hover:border-blue-500/40 rounded-2xl p-3 flex items-center gap-3 cursor-pointer transition shadow-xl"
                  >
                    <img src={ch.logo} alt="" className="w-10 h-10 object-contain rounded-xl bg-black/60 p-1 border border-white/10 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-white text-xs truncate">{ch.name}</h4>
                      <p className="text-[10px] text-gray-400 truncate">{ch.categoryName}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(ch.id);
                      }}
                      className="text-amber-400 p-1.5 hover:scale-110 transition"
                    >
                      <Star className="w-4 h-4 fill-amber-400" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Favorite Movies */}
          {(tab === 'all' || tab === 'movies') && favoriteMovies.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Film className="w-4 h-4" /> Cinema Movies
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-3.5 sm:gap-4">
                {favoriteMovies.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => onPlayMovie(m)}
                    className="bg-[#121422] border border-white/10 hover:border-amber-500/40 rounded-2xl p-2.5 cursor-pointer transition shadow-xl flex flex-col justify-between"
                  >
                    <div className="w-full aspect-[2/3] rounded-xl overflow-hidden mb-2 shrink-0 bg-slate-900">
                      <PosterImage src={m.poster} title={m.name} type="movie" />
                    </div>
                    <h4 className="font-bold text-white text-xs line-clamp-2 leading-snug">{m.name}</h4>
                    <p className="text-[10px] text-gray-400 mt-1">{m.year}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Favorite Series */}
          {(tab === 'all' || tab === 'series') && favoriteSeries.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-blue-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                <Clapperboard className="w-4 h-4" /> TV Series
              </h3>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(140px,1fr))] sm:grid-cols-[repeat(auto-fill,minmax(165px,1fr))] gap-3.5 sm:gap-4">
                {favoriteSeries.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => onSelectSeries && onSelectSeries(s)}
                    className="bg-[#121422] border border-white/10 hover:border-blue-500/40 rounded-2xl p-2.5 cursor-pointer transition shadow-xl flex flex-col justify-between"
                  >
                    <div className="w-full aspect-[2/3] rounded-xl overflow-hidden mb-2 shrink-0 bg-slate-900">
                      <PosterImage src={s.cover} title={s.name} type="series" />
                    </div>
                    <h4 className="font-bold text-white text-xs line-clamp-2 leading-snug">{s.name}</h4>
                    <p className="text-[10px] text-gray-400 mt-1">{s.year}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
