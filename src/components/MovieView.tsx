import React, { useState, useMemo, useEffect } from 'react';
import { Film, Search, Star, Play, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Movie, Category } from '../types';
import { PosterImage } from './PosterImage';
import { isChannelUpKey, isChannelDownKey, isBackKey } from '../utils/tizen';

interface MovieViewProps {
  movies: Movie[];
  categories: Category[];
  onPlayMovie: (movie: Movie) => void;
  favorites: string[];
  onToggleFavorite: (movieId: string) => void;
}

const ITEMS_PER_PAGE = 48;

export const MovieView: React.FC<MovieViewProps> = ({
  movies,
  categories,
  onPlayMovie,
  favorites,
  onToggleFavorite,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('all-movies');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [page, setPage] = useState<number>(1);

  // Reset page when category or search changes
  useEffect(() => {
    setPage(1);
  }, [selectedCatId, searchQuery]);

  const filteredMovies = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return movies.filter((m) => {
      const matchCat =
        selectedCatId === 'all-movies' ||
        selectedCatId === 'all' ||
        selectedCatId === '' ||
        String(m.categoryId) === String(selectedCatId) ||
        (m.categoryName && m.categoryName.toLowerCase() === selectedCatId.toLowerCase());

      if (!matchCat) return false;
      if (!query) return true;

      return (
        m.name.toLowerCase().includes(query) ||
        (m.genre && m.genre.toLowerCase().includes(query)) ||
        (m.cast && m.cast.toLowerCase().includes(query)) ||
        (m.director && m.director.toLowerCase().includes(query)) ||
        (m.year && String(m.year).includes(query))
      );
    });
  }, [movies, selectedCatId, searchQuery]);

  const totalPages = Math.ceil(filteredMovies.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);

  // Channel Up / Down remote key listener for page navigation & Back key for modal
  useEffect(() => {
    const handleTvKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'INPUT') return;

      if (isBackKey(e) && selectedMovie) {
        e.preventDefault();
        setSelectedMovie(null);
      } else if (isChannelUpKey(e)) {
        e.preventDefault();
        setPage((p) => Math.min(totalPages, p + 1));
      } else if (isChannelDownKey(e)) {
        e.preventDefault();
        setPage((p) => Math.max(1, p - 1));
      }
    };

    window.addEventListener('keydown', handleTvKey);
    return () => window.removeEventListener('keydown', handleTvKey);
  }, [totalPages, selectedMovie]);

  const paginatedMovies = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredMovies.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredMovies, currentPage]);

  const handleCategorySelect = (catId: string) => {
    setSelectedCatId(catId);
    setPage(1);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-500">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Movies VOD Library</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Showing <span className="text-white font-bold">{filteredMovies.length}</span> of {movies.length} cinema titles
            </p>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-500" />
          <input
            type="text"
            placeholder="Search movie title, actor, genre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/5 border border-white/10 focus:border-amber-500/60 rounded-full pl-9 pr-3 py-2 text-xs text-gray-200 placeholder-gray-500 outline-none transition"
          />
        </div>
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none shrink-0">
        {categories.map((cat) => {
          const isSelected = selectedCatId === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => handleCategorySelect(cat.id)}
              className={`px-4 py-2 rounded-2xl text-xs font-medium whitespace-nowrap transition border ${
                isSelected
                  ? 'bg-amber-500 border-amber-400 text-slate-950 font-bold shadow-lg shadow-amber-500/20'
                  : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat.name} {cat.count ? `(${cat.count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Pagination Bar Header if multiple pages */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-gray-400 shrink-0 border-b border-white/5 pb-2">
          <div>
            Page <span className="text-white font-bold">{currentPage}</span> of{' '}
            <span className="text-white font-bold">{totalPages}</span> ({filteredMovies.length} total results)
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition"
            >
              First
            </button>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>

            <span className="px-3 py-1 font-mono text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-xl">
              {currentPage} / {totalPages}
            </span>

            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPage(totalPages)}
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition"
            >
              Last
            </button>
          </div>
        </div>
      )}

      {/* Movie Grid */}
      {filteredMovies.length === 0 ? (
        <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Film className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-lg font-bold text-gray-300">No movies found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">Try searching for a different movie title or genre.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pr-1 scrollbar-thin scrollbar-thumb-white/10 content-start">
          {paginatedMovies.map((movie, idx) => {
            const isFav = favorites.includes(movie.id);

            return (
              <div
                key={movie.id}
                tabIndex={0}
                role="button"
                onClick={() => setSelectedMovie(movie)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedMovie(movie);
                  }
                }}
                className="group relative bg-[#1a1c2a] border border-white/5 hover:border-blue-500/40 rounded-2xl p-4 transition-all duration-200 shadow-xl flex flex-col justify-between focus:outline-none focus:ring-4 focus:ring-blue-500 focus:scale-[1.02] cursor-pointer"
              >
                <div>
                  {/* Top Bar: Number/Year Badge, Genre, Favorite Star */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 font-mono text-[10px] font-bold text-blue-400 shrink-0">
                        #{movie.year || (currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
                      </span>
                      <span className="text-[10px] font-medium text-gray-400 truncate max-w-[120px]">
                        {movie.genre || 'VOD Movie'}
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(movie.id);
                      }}
                      className={`p-1.5 rounded-lg border transition shrink-0 ${
                        isFav
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                          : 'bg-white/5 border-white/10 text-gray-500 hover:text-amber-400'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                    </button>
                  </div>

                  {/* Main Movie Info: Poster Thumbnail + Title & Metadata */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl bg-black/60 border border-white/10 p-1 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform overflow-hidden">
                      <img
                        src={movie.poster}
                        alt={movie.name}
                        loading="lazy"
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=300&q=80';
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-white text-sm truncate group-hover:text-blue-400 transition" title={movie.name}>
                        {movie.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-400 uppercase tracking-widest mt-0.5">
                        {movie.rating ? `★ ${movie.rating}` : 'FILM / MOVIE'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Full-Width Action Button */}
                <button
                  onClick={() => setSelectedMovie(movie)}
                  className="w-full py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition"
                >
                  <Play className="w-4 h-4 fill-white" /> Watch Movie
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Detailed Movie Modal */}
      {selectedMovie && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none">
          <div className="bg-[#0a0b14] border border-white/10 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl relative flex flex-col animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Backdrop Banner */}
            <div className="relative h-60 sm:h-64 w-full bg-black/60">
              <img
                src={selectedMovie.backdrop || selectedMovie.poster}
                alt=""
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0b14] via-[#0a0b14]/60 to-transparent" />

              <button
                onClick={() => setSelectedMovie(null)}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/80 border border-white/10 text-gray-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-4">
                <img
                  src={selectedMovie.poster}
                  alt=""
                  className="w-24 h-36 object-cover rounded-xl border-2 border-amber-500/50 shadow-2xl shrink-0 hidden sm:block"
                />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold text-[10px]">
                      {selectedMovie.genre || selectedMovie.categoryName || 'Cinema VOD'}
                    </span>
                    <span className="text-xs text-gray-300 font-medium">{selectedMovie.year}</span>
                    {selectedMovie.duration && (
                      <span className="text-xs text-gray-400 font-mono">• {selectedMovie.duration}</span>
                    )}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">{selectedMovie.name}</h2>
                </div>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4">
              {selectedMovie.plot && (
                <p className="text-gray-300 text-xs leading-relaxed">{selectedMovie.plot}</p>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs border-t border-b border-white/10 py-3 text-gray-400">
                {selectedMovie.director && (
                  <div>
                    <span className="text-gray-500 font-bold block">Director</span>
                    <span className="text-gray-200 font-medium">{selectedMovie.director}</span>
                  </div>
                )}
                {selectedMovie.rating && (
                  <div>
                    <span className="text-gray-500 font-bold block">Rating</span>
                    <span className="text-amber-400 font-bold flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-amber-400" /> {selectedMovie.rating} / 10
                    </span>
                  </div>
                )}
                {selectedMovie.cast && (
                  <div className="col-span-2">
                    <span className="text-gray-500 font-bold block">Starring Cast</span>
                    <span className="text-gray-200">{selectedMovie.cast}</span>
                  </div>
                )}
              </div>

              {/* Modal Buttons */}
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    const m = selectedMovie;
                    setSelectedMovie(null);
                    onPlayMovie(m);
                  }}
                  className="flex-1 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-xl shadow-amber-500/20 transition transform active:scale-95"
                >
                  <Play className="w-4 h-4 fill-slate-950" /> Stream Full Movie
                </button>

                <button
                  onClick={() => onToggleFavorite(selectedMovie.id)}
                  className={`p-3 rounded-full border transition ${
                    favorites.includes(selectedMovie.id)
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                      : 'bg-white/5 border-white/10 text-gray-300 hover:text-amber-400'
                  }`}
                >
                  <Star className={`w-5 h-5 ${favorites.includes(selectedMovie.id) ? 'fill-amber-400' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
