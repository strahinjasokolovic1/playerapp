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
  onOverlayChange?: (open: boolean) => void;
}

const ITEMS_PER_PAGE = 21;

export const MovieView: React.FC<MovieViewProps> = ({
  movies,
  categories,
  onPlayMovie,
  favorites,
  onToggleFavorite,
  onOverlayChange,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('all-movies');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMovie, setSelectedMovie] = useState<Movie | null>(null);
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    onOverlayChange?.(Boolean(selectedMovie));
    return () => onOverlayChange?.(false);
  }, [selectedMovie, onOverlayChange]);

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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/15 pb-4 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">Movies</h2>
          </div>
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-white/50" />
          <input
            type="text"
            data-tv-primary="true"
            data-tv-zone="header-controls"
            placeholder="Search movie title, actor, genre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent border border-white/20 focus:border-white rounded-xl pl-9 pr-3 py-2 text-xs text-white/90 placeholder-white/40 outline-none transition"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 -mx-1.5 overflow-x-auto p-1.5 scrollbar-none shrink-0">
        {categories.map((cat) => {
          const isSelected = selectedCatId === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => setSelectedCatId(cat.id)}
              data-tv-primary="true"
              data-tv-zone="categories"
              className={`px-4 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition border ${
                isSelected
                  ? 'bg-white/10 border-white text-white'
                  : 'bg-transparent border-white/20 text-white/60 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat.name} {cat.count ? `(${cat.count})` : ''}
            </button>
          );
        })}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-white/60 shrink-0 border-b border-white/15 pb-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              data-tv-primary="true"
              data-tv-zone="pagination"
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition"
            >
              First
            </button>
            <button
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              data-tv-primary="true"
              data-tv-zone="pagination"
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="px-3 py-1 font-mono text-[11px] font-semibold text-white bg-white/10 border border-white/40 rounded-xl">
              {currentPage} / {totalPages}
            </span>
            <button
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              data-tv-primary="true"
              data-tv-zone="pagination"
              data-tv-pagination-next="true"
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPage(totalPages)}
              data-tv-primary="true"
              data-tv-zone="pagination"
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition"
            >
              Last
            </button>
          </div>
        </div>
      )}

      {filteredMovies.length === 0 ? (
        <div className="flex-1 bg-transparent border border-white/20 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Film className="w-12 h-12 text-white/30 mb-3" />
          <h3 className="text-lg font-semibold text-white/80">No movies found</h3>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 items-start gap-4 -m-1.5 p-1.5 content-start">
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
                className="group relative h-[300px] sm:h-[320px] lg:h-[340px] shrink-0 bg-black border border-white/20 hover:border-white rounded-2xl overflow-hidden transition-all duration-200 cursor-pointer"
              >
                <div className="absolute inset-0 bg-black/40">
                  <PosterImage src={movie.poster} title={movie.name} type="movie" className="w-full h-full" />
                  <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-2">
                    <span className="px-1.5 py-0.5 rounded-md bg-black/80 font-mono text-[11px] text-white/80">
                      #{(currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
                    </span>
                    <button
                      data-tv-skip="true"
                      aria-label="Toggle favorite"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(movie.id);
                      }}
                      className={`p-1.5 rounded-lg border transition shrink-0 ${
                        isFav
                          ? 'bg-white/10 border-white/40 text-white'
                          : 'bg-black/60 border-white/20 text-white/80 hover:text-white'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black via-black/80 to-transparent">
                    <h3 className="text-white font-semibold text-xs leading-tight line-clamp-2 mb-2" title={movie.name}>
                      {movie.name || 'Untitled'}
                    </h3>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="shrink-0 text-white/80">
                        {movie.year || 'Year N/A'}
                      </span>
                      <span className="min-w-0 truncate text-white/60">
                        {movie.genre || 'Movie'}
                      </span>
                      <span className="shrink-0 text-white/80">
                        {movie.rating ? `★ ${movie.rating}` : '★ N/A'}
                      </span>
                    </div>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {selectedMovie && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 sm:p-6 select-none" data-tv-overlay="true">
          <div className="bg-black border border-white/20 rounded-2xl max-w-2xl w-full overflow-hidden relative flex flex-col animate-in fade-in zoom-in-95 duration-200">
            <div className="relative h-60 sm:h-64 w-full bg-black/60">
              <img src={selectedMovie.backdrop || selectedMovie.poster} alt="" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />

              <button
                onClick={() => setSelectedMovie(null)}
                data-tv-primary="true"
                data-tv-autofocus="true"
                data-tv-initial-focus="true"
                data-tv-modal-close="true"
                data-tv-zone="movie-modal"
                className="absolute top-4 right-4 p-2 rounded-full bg-black/80 border border-white/20 text-white/80 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-4">
                <img src={selectedMovie.poster} alt="" className="w-24 h-36 object-cover rounded-xl border border-white/20 shrink-0 hidden sm:block" />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded bg-white/10 text-white border border-white/40 font-semibold text-[11px]">
                      {selectedMovie.genre || selectedMovie.categoryName || 'Cinema VOD'}
                    </span>
                    <span className="text-xs text-white/80 font-medium">{selectedMovie.year}</span>
                    {selectedMovie.duration && <span className="text-xs text-white/60 font-mono">• {selectedMovie.duration}</span>}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-semibold text-white leading-tight">{selectedMovie.name}</h2>
                </div>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {selectedMovie.plot && <p className="text-white/80 text-xs leading-relaxed">{selectedMovie.plot}</p>}

              <div className="grid grid-cols-2 gap-3 text-xs border-t border-b border-white/20 py-3 text-white/60">
                {selectedMovie.director && (
                  <div>
                    <span className="text-white/50 font-semibold block">Director</span>
                    <span className="text-white/90 font-medium">{selectedMovie.director}</span>
                  </div>
                )}
                {selectedMovie.rating && (
                  <div>
                    <span className="text-white/50 font-semibold block">Rating</span>
                    <span className="text-white font-semibold flex items-center gap-1">
                      <Star className="w-3.5 h-3.5 fill-current" /> {selectedMovie.rating} / 10
                    </span>
                  </div>
                )}
                {selectedMovie.cast && (
                  <div className="col-span-2">
                    <span className="text-white/50 font-semibold block">Starring Cast</span>
                    <span className="text-white/90">{selectedMovie.cast}</span>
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
                  className="flex-1 py-3 rounded-xl bg-white hover:bg-white/85 text-black font-semibold text-xs flex items-center justify-center gap-2 transition transform active:scale-95"
                >
                  <Play className="w-4 h-4 fill-current" /> Stream Full Movie
                </button>

                <button
                  onClick={() => onToggleFavorite(selectedMovie.id)}
                  data-tv-primary="true"
                  data-tv-zone="movie-modal"
                  className={`p-3 rounded-full border transition ${
                    favorites.includes(selectedMovie.id)
                      ? 'bg-white/10 border-white/40 text-white'
                      : 'bg-transparent border-white/20 text-white/80 hover:text-white'
                  }`}
                >
                  <Star className={`w-5 h-5 ${favorites.includes(selectedMovie.id) ? 'fill-current' : ''}`} />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
