import React, { useState, useMemo, useEffect } from 'react';
import { Tv, Search, Star, ChevronLeft, ChevronRight } from 'lucide-react';
import { Channel, Category, AppSettings } from '../types';
import { isChannelUpKey, isChannelDownKey } from '../utils/tizen';

interface LiveTvViewProps {
  channels: Channel[];
  categories: Category[];
  onPlayChannel: (channel: Channel) => void;
  favorites: string[];
  onToggleFavorite: (channelId: string) => void;
  settings: AppSettings;
  /** True while offline channels are still being detected in the background. */
  checkingChannels?: boolean;
  /** Reports the channels on the current page so they can be health-checked first. */
  onVisibleChannelsChange?: (channels: Channel[]) => void;
}

const ITEMS_PER_PAGE = 48;

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  channels,
  categories,
  onPlayChannel,
  favorites,
  onToggleFavorite,
  settings,
  checkingChannels = false,
  onVisibleChannelsChange,
}) => {
  const [selectedCatId, setSelectedCatId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showOnlyFavorites, setShowOnlyFavorites] = useState(false);
  const [page, setPage] = useState<number>(1);

  // Reset page on filter changes
  useEffect(() => {
    setPage(1);
  }, [selectedCatId, searchQuery, showOnlyFavorites]);

  // Filter channels based on category, search query, and favorites filter
  const filteredChannels = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return channels.filter((ch) => {
      const matchCat =
        selectedCatId === 'all' ||
        selectedCatId === '' ||
        String(ch.categoryId) === String(selectedCatId) ||
        (ch.categoryName && ch.categoryName.toLowerCase() === selectedCatId.toLowerCase());

      const matchFav = !showOnlyFavorites || favorites.includes(ch.id);

      if (!matchCat || !matchFav) return false;
      if (!query) return true;

      return (
        ch.name.toLowerCase().includes(query) ||
        (ch.currentProgram?.title && ch.currentProgram.title.toLowerCase().includes(query)) ||
        (ch.categoryName && ch.categoryName.toLowerCase().includes(query)) ||
        (ch.num && String(ch.num) === query)
      );
    });
  }, [channels, selectedCatId, searchQuery, showOnlyFavorites, favorites]);

  const totalPages = Math.ceil(filteredChannels.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);

  // Channel Up / Channel Down key navigation for Smart TV remotes
  useEffect(() => {
    const handleTvKey = (e: KeyboardEvent) => {
      // Check if user is typing in an input
      const activeEl = document.activeElement;
      if (activeEl && activeEl.tagName === 'INPUT') return;

      if (isChannelUpKey(e)) {
        e.preventDefault();
        setPage((p) => Math.min(totalPages, p + 1));
      } else if (isChannelDownKey(e)) {
        e.preventDefault();
        setPage((p) => Math.max(1, p - 1));
      }
    };

    window.addEventListener('keydown', handleTvKey);
    return () => window.removeEventListener('keydown', handleTvKey);
  }, [totalPages]);

  const paginatedChannels = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredChannels.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredChannels, currentPage]);

  useEffect(() => {
    onVisibleChannelsChange?.(paginatedChannels);
  }, [paginatedChannels, onVisibleChannelsChange]);

  const handleCategorySelect = (catId: string) => {
    setSelectedCatId(catId);
    setPage(1);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/15 pb-4 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">Live TV</h2>
            {checkingChannels && (
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/50" role="status">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white/60" />
                Checking channels, offline ones will be hidden…
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Favorites Filter Toggle */}
          <button
            onClick={() => setShowOnlyFavorites(!showOnlyFavorites)}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className={`px-3.5 py-2 rounded-xl text-xs font-medium border flex items-center gap-2 transition ${
              showOnlyFavorites
                ? 'bg-white/10 border-white text-white'
                : 'bg-transparent border-white/20 text-white/80 hover:bg-white/10'
            }`}
          >
            <Star className={`w-4 h-4 ${showOnlyFavorites ? 'fill-current' : ''}`} />
            <span>Favorites</span>
          </button>

          {/* Search Box */}
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-white/50" />
            <input
              type="text"
              data-tv-primary="true"
              data-tv-zone="header-controls"
              placeholder="Filter this playlist..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent border border-white/20 focus:border-white rounded-xl pl-9 pr-3 py-2 text-xs text-white/90 placeholder-white/40 outline-none transition"
            />
          </div>
        </div>
      </div>

      {/* Categories Horizontal Scroll Bar */}
      <div className="flex items-center gap-2 -mx-1.5 overflow-x-auto p-1.5 scrollbar-none shrink-0">
        {categories.map((cat) => {
          const isSelected = selectedCatId === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => handleCategorySelect(cat.id)}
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

      {/* Pagination Controls Header */}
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
              onClick={() => setPage((p) => Math.max(1, p - 1))}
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
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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

      {/* Channels Display */}
      {filteredChannels.length === 0 ? (
        <div className="flex-1 bg-transparent border border-white/20 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Tv className="w-12 h-12 text-white/30 mb-3" />
          <h3 className="text-lg font-semibold text-white/80">No channels found</h3>
        </div>
      ) : settings.layoutMode === 'grid' ? (
        <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 -m-1.5 p-1.5">
          {paginatedChannels.map((channel, idx) => {
            const isFav = favorites.includes(channel.id);
            const prog = channel.currentProgram;

            return (
              <div
                key={channel.id}
                tabIndex={0}
                data-tv-primary="true"
                data-tv-zone="live-grid"
                data-tv-page-entry={idx === 0 ? 'true' : undefined}
                role="button"
                onClick={() => onPlayChannel(channel)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPlayChannel(channel);
                  }
                }}
                className="group relative bg-black border border-white/15 hover:border-white rounded-2xl p-4 transition-all duration-200 flex flex-col justify-between cursor-pointer"
              >
                <div>
                  {/* Top Bar: Channel Number, Category, Favorite Star */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {channel.num && (
                        <span className="px-2 py-0.5 rounded-md bg-transparent border border-white/20 font-mono text-[11px] font-semibold text-white">
                          #{channel.num}
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-white/60 truncate max-w-[120px]">
                        {channel.categoryName}
                      </span>
                    </div>

                    <button
                      data-tv-skip="true"
                      aria-label="Toggle favorite"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(channel.id);
                      }}
                      className={`p-1.5 rounded-lg border transition ${
                        isFav
                          ? 'bg-white/10 border-white/40 text-white'
                          : 'bg-transparent border-white/20 text-white/50 hover:text-white'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Channel Main Info: Logo + Name */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl bg-black/60 border border-white/20 p-1 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <img
                        src={channel.logo}
                        alt={channel.name}
                        loading="lazy"
                        className="w-full h-full object-contain rounded-lg"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (img.dataset.httpsTried !== '1' && /^http:\/\//i.test(img.src)) {
                            img.dataset.httpsTried = '1';
                            img.src = img.src.replace(/^http:\/\//i, 'https://');
                            return;
                          }
                          img.src =
                            'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&q=80';
                        }}
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-white text-sm truncate group-hover:text-white transition" title={channel.name}>
                        {channel.name}
                      </h3>
                    </div>
                  </div>

                  {/* EPG Program Info */}
                  {prog && (
                    <div className="bg-transparent border border-white/15 rounded-xl p-2.5 mb-3 text-xs">
                      <div className="flex items-center justify-between text-[11px] text-white/60 mb-1">
                        <span className="font-medium truncate text-white">{prog.title}</span>
                        <span className="font-mono text-white/50">{prog.startTime}</span>
                      </div>
                      {prog.description && (
                        <p className="text-[11px] text-white/60 line-clamp-1">{prog.description}</p>
                      )}
                      {prog.progress !== undefined && (
                        <div className="w-full h-1 bg-white/10 rounded-full mt-2 overflow-hidden">
                          <div
                            className="h-full bg-white rounded-full"
                            style={{ width: `${prog.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div className="flex-1 overflow-y-auto space-y-2 -m-1.5 p-1.5">
          {paginatedChannels.map((channel, idx) => {
            const isFav = favorites.includes(channel.id);
            const prog = channel.currentProgram;

            return (
              <div
                key={channel.id}
                tabIndex={0}
                data-tv-primary="true"
                data-tv-zone="live-list"
                data-tv-page-entry={idx === 0 ? 'true' : undefined}
                role="button"
                onClick={() => onPlayChannel(channel)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPlayChannel(channel);
                  }
                }}
                className="group bg-black border border-white/15 hover:border-white rounded-2xl p-3.5 flex items-center justify-between gap-4 cursor-pointer transition"
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  {channel.num && (
                    <span className="font-mono text-xs font-semibold text-white w-8 text-center shrink-0">
                      #{channel.num}
                    </span>
                  )}
                  <img
                    src={channel.logo}
                    alt=""
                    loading="lazy"
                    className="w-10 h-10 object-contain rounded-xl bg-black/60 border border-white/20 p-1 shrink-0"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.dataset.httpsTried !== '1' && /^http:\/\//i.test(img.src)) {
                        img.dataset.httpsTried = '1';
                        img.src = img.src.replace(/^http:\/\//i, 'https://');
                        return;
                      }
                      img.style.visibility = 'hidden';
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-white text-sm truncate group-hover:text-white transition">
                      {channel.name}
                    </h3>
                    <p className="text-xs text-white/60 truncate">
                      {prog?.title ? `NOW: ${prog.title}` : channel.categoryName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    data-tv-skip="true"
                    aria-label="Toggle favorite"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(channel.id);
                    }}
                    className={`p-2 rounded-xl border transition ${
                      isFav
                        ? 'bg-white/10 border-white/40 text-white'
                        : 'bg-transparent border-white/20 text-white/50 hover:text-white'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
