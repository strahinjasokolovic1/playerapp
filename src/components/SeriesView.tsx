import React, { useState, useMemo, useEffect } from 'react';
import { Clapperboard, Search, Star, Play, ChevronRight, X, ChevronLeft, Loader2 } from 'lucide-react';
import { Series, Category, Episode, Season } from '../types';
import { PosterImage } from './PosterImage';
import { isChannelUpKey, isChannelDownKey, isBackKey } from '../utils/tizen';
import { applyTvFocus } from '../utils/focusNavigation';

interface SeriesViewProps {
  seriesList: Series[];
  categories: Category[];
  onPlayEpisode: (series: Series, episode: Episode) => void;
  favorites: string[];
  onToggleFavorite: (seriesId: string) => void;
  onFetchSeriesDetails?: (seriesId: string) => Promise<Season[]>;
  initialSeries?: Series | null;
  onClearInitialSeries?: () => void;
  onOverlayChange?: (open: boolean) => void;
}

const ITEMS_PER_PAGE = 21;

export const SeriesView: React.FC<SeriesViewProps> = ({
  seriesList,
  categories,
  onPlayEpisode,
  favorites,
  onToggleFavorite,
  onFetchSeriesDetails,
  initialSeries,
  onClearInitialSeries,
  onOverlayChange,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('all-series');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSeries, setSelectedSeries] = useState<Series | null>(null);
  const [activeSeasonNum, setActiveSeasonNum] = useState<number>(1);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [page, setPage] = useState<number>(1);

  useEffect(() => {
    onOverlayChange?.(Boolean(selectedSeries));
    return () => onOverlayChange?.(false);
  }, [selectedSeries, onOverlayChange]);

  useEffect(() => {
    const onGoHome = () => handleCloseModal();
    window.addEventListener('ibo-go-home', onGoHome);
    return () => window.removeEventListener('ibo-go-home', onGoHome);
  }, []);

  const handleCloseModal = () => {
    setSelectedSeries(null);
    if (onClearInitialSeries) onClearInitialSeries();
  };

  useEffect(() => {
    if (initialSeries) {
      void handleOpenSeries(initialSeries);
    }
  }, [initialSeries]);

  useEffect(() => {
    setPage(1);
  }, [selectedCatId, searchQuery]);

  const filteredSeries = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return seriesList.filter((series) => {
      const matchCat =
        selectedCatId === 'all-series' ||
        selectedCatId === 'all' ||
        selectedCatId === '' ||
        String(series.categoryId) === String(selectedCatId) ||
        (series.categoryName && series.categoryName.toLowerCase() === selectedCatId.toLowerCase());

      if (!matchCat) return false;
      if (!query) return true;

      return (
        series.name.toLowerCase().includes(query) ||
        (series.genre && series.genre.toLowerCase().includes(query)) ||
        (series.categoryName && series.categoryName.toLowerCase().includes(query))
      );
    });
  }, [searchQuery, selectedCatId, seriesList]);

  const totalPages = Math.ceil(filteredSeries.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);

  useEffect(() => {
    const handleTvKey = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'INPUT') return;

      if (isBackKey(e) && selectedSeries) {
        e.preventDefault();
        handleCloseModal();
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
  }, [selectedSeries, totalPages]);

  useEffect(() => {
    if (!selectedSeries) return;

    const timer = window.setTimeout(() => {
      const closeTarget = document.querySelector<HTMLElement>('[data-tv-modal-close="true"][data-tv-zone="series-modal"]');
      const seasonTarget = document.querySelector<HTMLElement>('[data-tv-zone="season-tabs"]');
      const fallbackTarget = document.querySelector<HTMLElement>('[data-tv-zone="series-modal"][data-tv-autofocus="true"]');

      if (closeTarget) {
        applyTvFocus(closeTarget);
      } else if (seasonTarget) {
        applyTvFocus(seasonTarget);
      } else if (fallbackTarget) {
        applyTvFocus(fallbackTarget);
      }
    }, 60);

    return () => window.clearTimeout(timer);
  }, [selectedSeries]);

  const paginatedSeries = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredSeries.slice(start, start + ITEMS_PER_PAGE);
  }, [currentPage, filteredSeries]);

  const handleOpenSeries = async (series: Series) => {
    setSelectedSeries(series);
    setActiveSeasonNum(1);

    if ((!series.seasons || series.seasons.length === 0) && onFetchSeriesDetails) {
      setLoadingDetails(true);
      try {
        const fetchedSeasons = await onFetchSeriesDetails(series.id);
        setSelectedSeries((prev) => (prev ? { ...prev, seasons: fetchedSeasons } : null));
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingDetails(false);
      }
    }
  };

  const currentSeason = selectedSeries?.seasons?.find((season) => season.seasonNum === activeSeasonNum) || selectedSeries?.seasons?.[0];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/15 pb-4 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">Series</h2>
          </div>
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-white/50" />
          <input
            type="text"
            data-tv-primary="true"
            data-tv-zone="header-controls"
            placeholder="Search TV series title, genre..."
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

      {filteredSeries.length === 0 ? (
        <div className="flex-1 bg-transparent border border-white/20 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Clapperboard className="w-12 h-12 text-white/30 mb-3" />
          <h3 className="text-lg font-semibold text-white/80">No series found</h3>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 items-start gap-4 -m-1.5 p-1.5 content-start">
          {paginatedSeries.map((series, idx) => {
            const isFav = favorites.includes(series.id);

            return (
              <div
                key={series.id}
                tabIndex={0}
                data-tv-primary="true"
                data-tv-zone="series-grid"
                data-tv-page-entry={idx === 0 ? 'true' : undefined}
                role="button"
                onClick={() => void handleOpenSeries(series)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleOpenSeries(series);
                  }
                }}
                className="group relative h-[300px] sm:h-[320px] lg:h-[340px] shrink-0 bg-black border border-white/20 hover:border-white rounded-2xl overflow-hidden transition-all duration-200 cursor-pointer"
              >
                <div className="absolute inset-0 bg-black/40">
                  <PosterImage src={series.cover} title={series.name} type="series" className="w-full h-full" />
                  <div className="absolute inset-x-0 top-0 p-2 flex items-start justify-between gap-2">
                    <span className="px-1.5 py-0.5 rounded-md bg-black/80 font-mono text-[11px] text-white/80">
                      #{(currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
                    </span>
                    <button
                      data-tv-skip="true"
                      aria-label="Toggle favorite"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(series.id);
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
                    <h3 className="text-white font-semibold text-xs leading-tight line-clamp-2 mb-2" title={series.name}>
                      {series.name || 'Untitled'}
                    </h3>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="shrink-0 text-white/80">
                        {series.year || 'Year N/A'}
                      </span>
                      <span className="min-w-0 truncate text-white/60">
                        {series.genre || 'Series'}
                      </span>
                      <span className="shrink-0 text-white/80">
                        {series.rating ? `★ ${series.rating}` : '★ N/A'}
                      </span>
                    </div>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

      {selectedSeries && (
        <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4 sm:p-6 select-none" data-tv-overlay="true">
          <div className="bg-black border border-white/20 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-hidden relative flex flex-col">
            <div className="relative h-48 sm:h-56 w-full bg-black/60 shrink-0">
              <img src={selectedSeries.backdrop || selectedSeries.cover} alt="" className="w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black via-black/70 to-transparent" />

              <button
                onClick={handleCloseModal}
                data-tv-primary="true"
                data-tv-autofocus="true"
                data-tv-initial-focus="true"
                data-tv-modal-close="true"
                data-tv-zone="series-modal"
                className="absolute top-4 right-4 p-2 rounded-full bg-black/80 border border-white/20 text-white/80 hover:text-white transition"
                title="Close"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-4">
                <img src={selectedSeries.cover} alt="" className="w-20 h-28 object-cover rounded-xl border border-white/20 shrink-0 hidden sm:block" />
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 rounded bg-white/10 text-white border border-white/40 font-semibold text-[11px]">
                      {selectedSeries.genre || selectedSeries.categoryName || 'TV Series'}
                    </span>
                    <span className="text-xs text-white/80 font-medium">{selectedSeries.year}</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-semibold text-white leading-tight">{selectedSeries.name}</h2>
                </div>
              </div>
            </div>

            <div className="p-6 flex-1 overflow-y-auto space-y-4">
              {selectedSeries.plot && <p className="text-white/80 text-xs leading-relaxed">{selectedSeries.plot}</p>}

              {loadingDetails ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                  <Loader2 className="w-8 h-8 text-white animate-spin" />
                  <span className="text-white/80 text-xs font-semibold">Loading seasons and episodes...</span>
                </div>
              ) : selectedSeries.seasons && selectedSeries.seasons.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 -m-1.5 overflow-x-auto p-1.5 scrollbar-none">
                    {selectedSeries.seasons.map((season) => (
                      <button
                        key={season.seasonNum}
                        onClick={() => setActiveSeasonNum(season.seasonNum)}
                        data-tv-primary="true"
                        data-tv-zone="season-tabs"
                        className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition border ${
                          activeSeasonNum === season.seasonNum
                            ? 'bg-white/10 border-white text-white'
                            : 'bg-transparent border-white/20 text-white/60 hover:text-white'
                        }`}
                      >
                        Season {season.seasonNum} ({season.episodes?.length || 0})
                      </button>
                    ))}
                  </div>

                  {currentSeason?.episodes && currentSeason.episodes.length > 0 ? (
                    <div className="space-y-2">
                      {currentSeason.episodes.map((episode) => (
                        <div
                          key={episode.id}
                          tabIndex={0}
                          data-tv-primary="true"
                          data-tv-zone="episode-list"
                          role="button"
                          onClick={() => {
                            onPlayEpisode(selectedSeries, episode);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onPlayEpisode(selectedSeries, episode);
                            }
                          }}
                          className="group bg-transparent border border-white/20 hover:border-white focus:border-white p-3 rounded-2xl flex items-center justify-between gap-3 cursor-pointer transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-full bg-white/10 border border-white/40 text-white font-mono text-xs font-semibold flex items-center justify-center shrink-0">
                              E{episode.episodeNum}
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-semibold text-white text-xs truncate group-hover:text-white transition">
                                {episode.title}
                              </h4>
                              {episode.duration && <span className="text-[11px] text-white/60 font-mono">{episode.duration}</span>}
                            </div>
                          </div>

                          <Play className="w-4 h-4 shrink-0 text-white/60 fill-current" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-6 text-white/50 text-xs">No episodes listed for this season.</div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center flex flex-col items-center justify-center gap-2">
                  <p className="text-white/60 text-xs font-medium">No seasons or episodes are available for this series yet.</p>
                  {onFetchSeriesDetails && (
                    <button
                      onClick={() => void handleOpenSeries(selectedSeries)}
                      data-tv-primary="true"
                      data-tv-zone="series-modal"
                      className="mt-2 px-4 py-2 rounded-xl bg-white/10 border border-white/40 text-white hover:bg-white hover:text-black transition text-xs font-semibold"
                    >
                      Retry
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
