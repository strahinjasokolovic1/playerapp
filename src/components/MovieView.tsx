import React, { useState, useMemo, useEffect } from 'react';
import { Film, Search, Star, Play, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Movie, Category } from '../types';
import { PosterImage } from './PosterImage';
import { isChannelUpKey, isChannelDownKey, isBackKey } from '../utils/tizen';
import { applyTvFocus } from '../utils/focusNavigation';

interface MovieViewProps {
  movies: Movie[];
  categories: Category[];
  onPlayMovie: (movie: Movie) => void;
  favorites: string[];
  onToggleFavorite: (movieId: string) => void;
}

const ITEMS_PER_PAGE = 21;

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

  useEffect(() => {
    const onGoHome = () => setSelectedMovie(null);
    window.addEventListener('ibo-go-home', onGoHome);
    return () => window.removeEventListener('ibo-go-home', onGoHome);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [selectedCatId, searchQuery]);

  const filteredMovies = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return movies.filter((movie) => {
      const matchCat =
        selectedCatId === 'all-movies' ||
        selectedCatId === 'all' ||
        selectedCatId === '' ||
        String(movie.categoryId) === String(selectedCatId) ||
        (movie.categoryName && movie.categoryName.toLowerCase() === selectedCatId.toLowerCase());

      if (!matchCat) return false;
      if (!query) return true;

      return (
        movie.name.toLowerCase().includes(query) ||
        (movie.genre && movie.genre.toLowerCase().includes(query)) ||
        (movie.cast && movie.cast.toLowerCase().includes(query)) ||
        (movie.director && movie.director.toLowerCase().includes(query)) ||
        (movie.year && String(movie.year).includes(query))
      );
    });
  }, [movies, selectedCatId, searchQuery]);

  const totalPages = Math.ceil(filteredMovies.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    const handleTvKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'INPUT') return;

      if (isBackKey(e) && selectedMovie) {
        e.preventDefault();
        setSelectedMovie(null);
      } else if (isChannelUpKey(e)) {
        e.preventDefault();
        setPage((prev) => Math.min(totalPages, prev + 1));
      } else if (isChannelDownKey(e)) {
        e.preventDefault();
        setPage((prev) => Math.max(1, prev - 1));
      }
    };

    window.addEventListener('keydown', handleTvKey);
    return () => window.removeEventListener('keydown', handleTvKey);
  }, [selectedMovie, totalPages]);

  useEffect(() => {
    if (!selectedMovie) return;

    const timer = window.setTimeout(() => {
      const target = document.querySelector<HTMLElement>('[data-tv-autofocus="true"][data-tv-zone="movie-modal"]');
      if (target) {
        applyTvFocus(target);
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [selectedMovie]);

  const paginatedMovies = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredMovies.slice(start, start + ITEMS_PER_PAGE);
  }, [currentPage, filteredMovies]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-amber-500">
            <Film className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Movies VOD Library</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Showing <span className="text-white font-bold">{filteredMovies.length}</span> of {movies.length} titles
            </p>
          </div>
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-500" />
          <input
            type="text"
            data-tv-primary="true"
            data-tv-zone="header-controls"
            placeholder="Search movie title, actor, genre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/5 border border-white/10 focus:border-amber-500/60 rounded-full pl-9 pr-3 py-2 text-xs text-gray-200 placeholder-gray-500 outline-none transition"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none shrink-0">
        {categories.map((cat) => {
          const isSelected = selectedCatId === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCatId(cat.id)}
              data-tv-primary="true"
              data-tv-zone="categories"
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

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-gray-400 shrink-0 border-b border-white/5 pb-2">
          <div>
            Page <span className="text-white font-bold">{currentPage}</span> of{' '}
            <span className="text-white font-bold">{totalPages}</span> ({filteredMovies.length} total results)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              data-tv-primary="true"
              data-tv-zone="pagination"
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition"
            >
              First
            </button>
            <button
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              data-tv-primary="true"
              data-tv-zone="pagination"
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="px-3 py-1 font-mono text-[11px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-xl">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              data-tv-primary="true"
              data-tv-zone="pagination"
              data-tv-pagination-next="true"
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPage(totalPages)}
              data-tv-primary="true"
              data-tv-zone="pagination"
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition"
            >
              Last
            </button>
          </div>
        </div>
      )}

      {filteredMovies.length === 0 ? (
        <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Film className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-lg font-bold text-gray-300">No movies found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">Try searching for a different movie title or genre.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 items-start gap-4 pr-1 scrollbar-thin scrollbar-thumb-white/10 content-start">
          {paginatedMovies.map((movie, idx) => {
            const isFav = favorites.includes(movie.id);

            return (
              <div
                key={movie.id}
                tabIndex={0}
                data-tv-primary="true"
                data-tv-zone="movie-grid"
                data-tv-page-entry={idx === 0 ? 'true' : undefined}
                role="button"
                onClick={() => setSelectedMovie(movie)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedMovie(movie);
                  }
                }}
                className="group relative h-full bg-[#141726] border border-white/10 hover:border-amber-500/50 rounded-2xl overflow-hidden transition-all duration-200 shadow-xl flex flex-col focus:outline-none focus:ring-4 focus:ring-amber-500 focus:scale-[1.02] cursor-pointer min-h-[320px]"
              >
                <div className="relative aspect-[2/3] bg-black/40">
                  <PosterImage src={movie.poster} title={movie.name} type="movie" className="w-full h-full" />
                  <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-2">
                    <span className="px-2 py-1 rounded-lg bg-black/70 border border-white/10 font-mono text-[10px] font-bold text-amber-300 backdrop-blur-sm">
                      #{(currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
                    </span>
                    <button
                      data-tv-skip="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(movie.id);
                      }}
                      className={`p-1.5 rounded-lg border transition shrink-0 backdrop-blur-sm ${
                        isFav
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                          : 'bg-black/60 border-white/10 text-gray-300 hover:text-amber-400'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                    </button>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black via-black/80 to-transparent">
                    <h3 className="text-white font-bold text-xs leading-tight line-clamp-2 mb-2" title={movie.name}>
                      {movie.name || 'Untitled'}
                    </h3>
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="px-2 py-1 rounded-full bg-white/10 text-white/90 truncate">
                        {movie.genre || 'Movie'}
                      </span>
                      <span className="px-2 py-1 rounded-full bg-amber-500/20 text-amber-300 font-bold">
                        {movie.rating ? `★ ${movie.rating}` : '★ N/A'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex-1 p-3 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-white text-sm leading-tight line-clamp-2 min-h-[2.5rem] group-hover:text-amber-300 transition" title={movie.name}>
                      {movie.name}
                    </h3>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-gray-400">
                      <span className="truncate">{movie.year || 'Unknown year'}</span>
                      <span className="truncate">{movie.duration || 'VOD stream'}</span>
                    </div>
                  </div>

                  <button
                    data-tv-skip="true"
                    onClick={() => setSelectedMovie(movie)}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition"
                  >
                    <Play className="w-4 h-4 fill-slate-950" /> Watch Movie
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedMovie && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none" data-tv-overlay="true">
          <div className="bg-[#0a0b14] border border-white/10 rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl relative flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="relative h-60 sm:h-64 w-full bg-black/60">
              <img src={selectedMovie.backdrop || selectedMovie.poster} alt="" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0b14] via-[#0a0b14]/60 to-transparent" />

              <button
                onClick={() => setSelectedMovie(null)}
                data-tv-primary="true"
                data-tv-autofocus="true"
                data-tv-initial-focus="true"
                data-tv-modal-close="true"
                data-tv-zone="movie-modal"
                className="absolute top-4 right-4 p-2 rounded-full bg-black/80 border border-white/10 text-gray-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-4">
                <img src={selectedMovie.poster} alt="" className="w-24 h-36 object-cover rounded-xl border-2 border-amber-500/50 shadow-2xl shrink-0 hidden sm:block" />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold text-[10px]">
                      {selectedMovie.genre || selectedMovie.categoryName || 'Cinema VOD'}
                    </span>
                    <span className="text-xs text-gray-300 font-medium">{selectedMovie.year}</span>
                    {selectedMovie.duration && <span className="text-xs text-gray-400 font-mono">• {selectedMovie.duration}</span>}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">{selectedMovie.name}</h2>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {selectedMovie.plot && <p className="text-gray-300 text-xs leading-relaxed">{selectedMovie.plot}</p>}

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

              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => {
                    const movie = selectedMovie;
                    setSelectedMovie(null);
                    onPlayMovie(movie);
                  }}
                  data-tv-primary="true"
                  data-tv-autofocus="true"
                  data-tv-zone="movie-modal"
                  className="flex-1 py-3 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-xl shadow-amber-500/20 transition transform active:scale-95"
                >
                  <Play className="w-4 h-4 fill-slate-950" /> Stream Full Movie
                </button>

                <button
                  onClick={() => onToggleFavorite(selectedMovie.id)}
                  data-tv-primary="true"
                  data-tv-zone="movie-modal"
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
