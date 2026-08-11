import React, { useState, useMemo, useEffect } from 'react';
import { Clapperboard, Search, Star, Play, ChevronRight, X, ChevronLeft, Loader2 } from 'lucide-react';
import { Series, Category, Episode, Season } from '../types';
import { PosterImage } from './PosterImage';
import { isChannelUpKey, isChannelDownKey, isBackKey } from '../utils/tizen';

interface SeriesViewProps {
  seriesList: Series[];
  categories: Category[];
  onPlayEpisode: (series: Series, episode: Episode) => void;
  favorites: string[];
  onToggleFavorite: (seriesId: string) => void;
  onFetchSeriesDetails?: (seriesId: string) => Promise<Season[]>;
  initialSeries?: Series | null;
  onClearInitialSeries?: () => void;
}

const ITEMS_PER_PAGE = 48;

export const SeriesView: React.FC<SeriesViewProps> = ({
  seriesList,
  categories,
  onPlayEpisode,
  favorites,
  onToggleFavorite,
  onFetchSeriesDetails,
  initialSeries,
  onClearInitialSeries,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('all-series');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSeries, setSelectedSeries] = useState<Series | null>(null);
  const [activeSeasonNum, setActiveSeasonNum] = useState<number>(1);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);

  // Auto open series if passed via initialSeries (e.g. from search modal)
  useEffect(() => {
    if (initialSeries) {
      handleOpenSeries(initialSeries);
    }
  }, [initialSeries]);

  const handleCloseModal = () => {
    setSelectedSeries(null);
    if (onClearInitialSeries) onClearInitialSeries();
  };

  // Reset page on filter changes
  useEffect(() => {
    setPage(1);
  }, [selectedCatId, searchQuery]);

  const filteredSeries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return seriesList.filter((s) => {
      const matchCat =
        selectedCatId === 'all-series' ||
        selectedCatId === 'all' ||
        selectedCatId === '' ||
        String(s.categoryId) === String(selectedCatId) ||
        (s.categoryName && s.categoryName.toLowerCase() === selectedCatId.toLowerCase());

      if (!matchCat) return false;
      if (!query) return true;

      return (
        s.name.toLowerCase().includes(query) ||
        (s.genre && s.genre.toLowerCase().includes(query)) ||
        (s.categoryName && s.categoryName.toLowerCase().includes(query))
      );
    });
  }, [seriesList, selectedCatId, searchQuery]);

  const totalPages = Math.ceil(filteredSeries.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);

  // Channel Up / Down remote key listener for page navigation & Back key for modal
  useEffect(() => {
    const handleTvKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'INPUT') return;

      if (isBackKey(e) && selectedSeries) {
        e.preventDefault();
        handleCloseModal();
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
  }, [totalPages, selectedSeries]);

  const paginatedSeries = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredSeries.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredSeries, currentPage]);

  const handleOpenSeries = async (ser: Series) => {
    setSelectedSeries(ser);
    setActiveSeasonNum(1);

    if ((!ser.seasons || ser.seasons.length === 0) && onFetchSeriesDetails) {
      setLoadingDetails(true);
      try {
        const fetchedSeasons = await onFetchSeriesDetails(ser.id);
        setSelectedSeries((prev) => (prev ? { ...prev, seasons: fetchedSeasons } : null));
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingDetails(false);
      }
    }
  };

  const handleCategorySelect = (catId: string) => {
    setSelectedCatId(catId);
    setPage(1);
  };

  const currentSeason = selectedSeries?.seasons?.find((s) => s.seasonNum === activeSeasonNum) || selectedSeries?.seasons?.[0];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <Clapperboard className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">TV Series & Shows</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Showing <span className="text-white font-bold">{filteredSeries.length}</span> of {seriesList.length} series collections
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-500" />
          <input
            type="text"
            placeholder="Search TV series title, genre..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/5 border border-white/10 focus:border-blue-500/60 rounded-full pl-9 pr-3 py-2 text-xs text-gray-200 placeholder-gray-500 outline-none transition"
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
                  ? 'bg-blue-600 border-blue-500 text-white font-bold shadow-lg shadow-blue-600/20'
                  : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat.name} {cat.count ? `(${cat.count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-gray-400 shrink-0 border-b border-white/5 pb-2">
          <div>
            Page <span className="text-white font-bold">{currentPage}</span> of{' '}
            <span className="text-white font-bold">{totalPages}</span> ({filteredSeries.length} total series)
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

            <span className="px-3 py-1 font-mono text-[11px] font-bold text-blue-400 bg-blue-600/10 border border-blue-500/30 rounded-xl">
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

      {/* Series Grid */}
      {filteredSeries.length === 0 ? (
        <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Clapperboard className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-lg font-bold text-gray-300">No series found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">Try selecting a different category or search term.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pr-1 scrollbar-thin scrollbar-thumb-white/10 content-start">
          {paginatedSeries.map((ser, idx) => {
            const isFav = favorites.includes(ser.id);

            return (
              <div
                key={ser.id}
                tabIndex={0}
                role="button"
                onClick={() => handleOpenSeries(ser)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleOpenSeries(ser);
                  }
                }}
                className="group relative bg-[#1a1c2a] border border-white/5 hover:border-blue-500/40 rounded-2xl p-4 transition-all duration-200 shadow-xl flex flex-col justify-between focus:outline-none focus:ring-4 focus:ring-blue-500 focus:scale-[1.02] cursor-pointer"
              >
                <div>
                  {/* Top Bar: Number Badge, Category Name, Favorite Star */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 font-mono text-[10px] font-bold text-blue-400 shrink-0">
                        #{ (currentPage - 1) * ITEMS_PER_PAGE + idx + 1 }
                      </span>
                      <span className="text-[10px] font-medium text-gray-400 truncate max-w-[120px]">
                        {categories.find((c) => c.id === ser.categoryId)?.name || 'Series VOD'}
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(ser.id);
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

                  {/* Main Series Info: Poster Thumbnail + Title & Rating */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl bg-black/60 border border-white/10 p-1 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform overflow-hidden">
                      <img
                        src={ser.cover}
                        alt={ser.name}
                        loading="lazy"
                        className="w-full h-full object-cover rounded-lg"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src =
                            'https://images.unsplash.com/photo-1574375927938-d5a98e8ffe85?w=300&q=80';
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-bold text-white text-sm truncate group-hover:text-blue-400 transition" title={ser.name}>
                        {ser.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-400 uppercase tracking-widest mt-0.5">
                        {ser.rating ? `★ ${ser.rating}` : 'SERIES VOD'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Full-Width Action Button */}
                <button
                  onClick={() => handleOpenSeries(ser)}
                  className="w-full py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition"
                >
                  <Play className="w-4 h-4 fill-white" /> View Series
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Series Episodes & Seasons Detail Modal */}
      {selectedSeries && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 select-none">
          <div className="bg-[#0a0b14] border border-white/10 rounded-3xl max-w-3xl w-full max-h-[85vh] overflow-hidden shadow-2xl relative flex flex-col">
            {/* Modal Header Banner */}
            <div className="relative h-48 sm:h-56 w-full bg-black/60 shrink-0">
              <img
                src={selectedSeries.backdrop || selectedSeries.cover}
                alt=""
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0b14] via-[#0a0b14]/70 to-transparent" />

              <button
                onClick={handleCloseModal}
                className="absolute top-4 left-4 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-black/80 backdrop-blur-md border border-white/20 text-white hover:bg-rose-600 font-bold text-xs transition shadow-2xl focus:ring-4 focus:ring-blue-500"
                title="Nazad (TV Back / Esc)"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Nazad / Back</span>
              </button>

              <button
                onClick={handleCloseModal}
                className="absolute top-4 right-4 p-2 rounded-full bg-black/80 border border-white/10 text-gray-300 hover:text-white transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-4">
                <img
                  src={selectedSeries.cover}
                  alt=""
                  className="w-20 h-28 object-cover rounded-xl border-2 border-blue-500/50 shadow-2xl shrink-0 hidden sm:block"
                />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-400 border border-blue-500/30 font-bold text-[10px]">
                      {selectedSeries.genre || selectedSeries.categoryName || 'TV Series'}
                    </span>
                    <span className="text-xs text-gray-300 font-medium">{selectedSeries.year}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">{selectedSeries.name}</h2>
                </div>
              </div>
            </div>

            {/* Modal Seasons & Episodes List */}
            <div className="p-6 flex-1 overflow-y-auto space-y-4 scrollbar-thin scrollbar-thumb-white/10">
              {selectedSeries.plot && (
                <p className="text-gray-300 text-xs leading-relaxed">{selectedSeries.plot}</p>
              )}

              {loadingDetails ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
                  <span className="text-gray-300 text-xs font-semibold">Učitavanje sezona i epizoda sa servera...</span>
                </div>
              ) : selectedSeries.seasons && selectedSeries.seasons.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                    {selectedSeries.seasons.map((s) => (
                      <button
                        key={s.seasonNum}
                        onClick={() => setActiveSeasonNum(s.seasonNum)}
                        className={`px-4 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition border ${
                          activeSeasonNum === s.seasonNum
                            ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                            : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                        }`}
                      >
                        Season {s.seasonNum} ({s.episodes?.length || 0})
                      </button>
                    ))}
                  </div>

                  {/* Episodes Grid/List */}
                  {currentSeason?.episodes && currentSeason.episodes.length > 0 ? (
                    <div className="space-y-2">
                      {currentSeason.episodes.map((ep) => (
                        <div
                          key={ep.id}
                          tabIndex={0}
                          role="button"
                          onClick={() => {
                            const s = selectedSeries;
                            handleCloseModal();
                            onPlayEpisode(s, ep);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              const s = selectedSeries;
                              handleCloseModal();
                              onPlayEpisode(s, ep);
                            }
                          }}
                          className="group bg-white/5 border border-white/10 hover:border-blue-500/60 focus:border-blue-400 focus:bg-blue-600/20 focus:ring-4 focus:ring-blue-500 p-3 rounded-2xl flex items-center justify-between gap-3 cursor-pointer transition focus:outline-none"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-blue-600/20 border border-blue-500/40 text-blue-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                              E{ep.episodeNum}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-white text-xs truncate group-hover:text-blue-400 transition">
                                {ep.title}
                              </h4>
                              {ep.duration && (
                                <span className="text-[10px] text-gray-400 font-mono">{ep.duration}</span>
                              )}
                            </div>
                          </div>

                          <button className="px-3 py-1.5 rounded-full bg-blue-600 text-white text-xs font-medium flex items-center gap-1.5 shadow-md shrink-0">
                            <Play className="w-3.5 h-3.5 fill-white" /> Play
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-gray-500 text-xs">No episodes listed for this season.</div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center flex flex-col items-center justify-center gap-2">
                  <p className="text-gray-400 text-xs font-medium">Nema dostupnih epizoda ili sezona za ovu seriju.</p>
                  {onFetchSeriesDetails && (
                    <button
                      onClick={() => handleOpenSeries(selectedSeries)}
                      className="mt-2 px-4 py-2 rounded-xl bg-blue-600/20 border border-blue-500/40 text-blue-400 hover:bg-blue-600 hover:text-white transition text-xs font-bold"
                    >
                      Pokušaj ponovo
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
