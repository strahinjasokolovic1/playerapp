import React, { useState, useMemo, useEffect } from 'react';
import { Tv, Search, Star, Play, Radio, ChevronLeft, ChevronRight } from 'lucide-react';
import { Channel, Category, AppSettings } from '../types';
import { isChannelUpKey, isChannelDownKey } from '../utils/tizen';

interface LiveTvViewProps {
  channels: Channel[];
  categories: Category[];
  onPlayChannel: (channel: Channel) => void;
  favorites: string[];
  onToggleFavorite: (channelId: string) => void;
  settings: AppSettings;
}

const ITEMS_PER_PAGE = 48;

export const LiveTvView: React.FC<LiveTvViewProps> = ({
  channels,
  categories,
  onPlayChannel,
  favorites,
  onToggleFavorite,
  settings,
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

  const handleCategorySelect = (catId: string) => {
    setSelectedCatId(catId);
    setPage(1);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <Radio className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Live Channels</h2>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Favorites Filter Toggle */}
          <button
            onClick={() => setShowOnlyFavorites(!showOnlyFavorites)}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className={`px-3.5 py-2 rounded-full text-xs font-medium border flex items-center gap-2 transition ${
              showOnlyFavorites
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10'
            }`}
          >
            <Star className={`w-4 h-4 ${showOnlyFavorites ? 'fill-amber-400' : ''}`} />
            <span>Favorites</span>
          </button>

          {/* Search Box */}
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-500" />
            <input
              type="text"
              data-tv-primary="true"
              data-tv-zone="header-controls"
              placeholder="Filter channels..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/5 border border-white/10 focus:border-blue-500/60 rounded-full pl-9 pr-3 py-2 text-xs text-gray-200 placeholder-gray-500 outline-none transition"
            />
          </div>
        </div>
      </div>

      {/* Categories Horizontal Scroll Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none shrink-0">
        {categories.map((cat) => {
          const isSelected = selectedCatId === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => handleCategorySelect(cat.id)}
              data-tv-primary="true"
              data-tv-zone="categories"
              className={`px-4 py-2 rounded-2xl text-xs font-medium whitespace-nowrap transition border ${
                isSelected
                  ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/20 font-bold'
                  : 'bg-white/5 border-white/10 text-gray-400 hover:text-white hover:bg-white/10'
              }`}
            >
              {cat.name} {cat.count ? `(${cat.count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Pagination Controls Header */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-gray-400 shrink-0 border-b border-white/5 pb-2">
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
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              data-tv-primary="true"
              data-tv-zone="pagination"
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

      {/* Channels Display */}
      {filteredChannels.length === 0 ? (
        <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Tv className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-lg font-bold text-gray-300">No channels found</h3>
        </div>
      ) : settings.layoutMode === 'grid' ? (
        <div className="flex-1 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pr-1 scrollbar-thin scrollbar-thumb-white/10">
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
                className="group relative bg-[#1a1c2a] border border-white/5 hover:border-blue-500/40 rounded-2xl p-4 transition-all duration-200 shadow-xl flex flex-col justify-between focus:outline-none focus:ring-4 focus:ring-blue-500 focus:scale-[1.02] cursor-pointer"
              >
                <div>
                  {/* Top Bar: Channel Number, Category, Favorite Star */}
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      {channel.num && (
                        <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 font-mono text-[10px] font-bold text-blue-400">
                          #{channel.num}
                        </span>
                      )}
                      <span className="text-[10px] font-medium text-gray-400 truncate max-w-[120px]">
                        {channel.categoryName}
                      </span>
                    </div>

                    <button
                      data-tv-skip="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(channel.id);
                      }}
                      className={`p-1.5 rounded-lg border transition ${
                        isFav
                          ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                          : 'bg-white/5 border-white/10 text-gray-500 hover:text-amber-400'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-amber-400' : ''}`} />
                    </button>
                  </div>

                  {/* Channel Main Info: Logo + Name */}
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 rounded-xl bg-black/60 border border-white/10 p-1 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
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
                      <h3 className="font-bold text-white text-sm truncate group-hover:text-blue-400 transition" title={channel.name}>
                        {channel.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-400 uppercase tracking-widest mt-0.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-blue-500" /> LIVE TV
                      </span>
                    </div>
                  </div>

                  {/* EPG Program Info */}
                  {prog && (
                    <div className="bg-white/5 border border-white/5 rounded-xl p-2.5 mb-3 text-xs">
                      <div className="flex items-center justify-between text-[10px] text-gray-400 mb-1">
                        <span className="font-medium truncate text-blue-300">{prog.title}</span>
                        <span className="font-mono text-gray-500">{prog.startTime}</span>
                      </div>
                      {prog.description && (
                        <p className="text-[10px] text-gray-400 line-clamp-1">{prog.description}</p>
                      )}
                      {prog.progress !== undefined && (
                        <div className="w-full h-1 bg-white/10 rounded-full mt-2 overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full"
                            style={{ width: `${prog.progress}%` }}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Play Button */}
                <button
                  data-tv-skip="true"
                  onClick={() => onPlayChannel(channel)}
                  className="w-full py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition"
                >
                  <Play className="w-4 h-4 fill-white" /> Watch Channel
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        /* List View */
        <div className="flex-1 overflow-y-auto space-y-2 pr-1 scrollbar-thin scrollbar-thumb-white/10">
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
                className="group bg-[#1a1c2a] border border-white/5 hover:border-blue-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-4 cursor-pointer transition shadow-xl"
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  {channel.num && (
                    <span className="font-mono text-xs font-bold text-blue-400 w-8 text-center shrink-0">
                      #{channel.num}
                    </span>
                  )}
                  <img
                    src={channel.logo}
                    alt=""
                    loading="lazy"
                    className="w-10 h-10 object-contain rounded-xl bg-black/60 border border-white/10 p-1 shrink-0"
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
                    <h3 className="font-bold text-white text-sm truncate group-hover:text-blue-400 transition">
                      {channel.name}
                    </h3>
                    <p className="text-xs text-gray-400 truncate">
                      {prog?.title ? `NOW: ${prog.title}` : channel.categoryName}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    data-tv-skip="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(channel.id);
                    }}
                    className={`p-2 rounded-xl border transition ${
                      isFav
                        ? 'bg-amber-500/20 border-amber-500/40 text-amber-400'
                        : 'bg-white/5 border-white/10 text-gray-500 hover:text-amber-400'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400' : ''}`} />
                  </button>

                  <button data-tv-skip="true" className="px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center gap-1.5 shadow-lg shadow-blue-600/20">
                    <Play className="w-3.5 h-3.5 fill-white" /> Watch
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
