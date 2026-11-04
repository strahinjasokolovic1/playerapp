import React, { useState, useEffect } from 'react';
import { Search, LayoutGrid, List, ChevronDown, Check, Maximize, Minimize, LogOut } from 'lucide-react';
import { Playlist, AppSettings } from '../types';
import { getFullscreenElement, toggleDocumentFullscreen } from '../utils/fullscreen';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

interface NavbarProps {
  playlists: Playlist[];
  activePlaylist: Playlist | null;
  onSelectPlaylist: (playlistId: string) => void;
  onOpenSearch: () => void;
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onLogout?: () => void;
  hidden?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  playlists,
  activePlaylist,
  onSelectPlaylist,
  onOpenSearch,
  settings,
  onUpdateSettings,
  onLogout,
  hidden = false,
}) => {
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [showPlaylistDropdown, setShowPlaylistDropdown] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!getFullscreenElement());
    };
    handleFsChange();
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  const toggleFullscreen = () => {
    toggleDocumentFullscreen();
  };

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
      );
      setDateStr(
        now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  if (hidden) return null;

  return (
    <header className="h-16 bg-black border-b border-white/15 px-6 flex items-center justify-between gap-4 select-none">
      {/* Active playlist menu */}
      <div className="flex items-center">
        <div className="relative hidden md:block">
          <button
            onClick={() => setShowPlaylistDropdown(!showPlaylistDropdown)}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className="flex h-9 items-center gap-2 px-3 rounded-xl border border-white/20 hover:bg-white/10 text-xs text-white font-medium transition"
          >
            <span className="truncate max-w-[160px]">
              {activePlaylist ? activePlaylist.name : 'No Playlist'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-white/60" />
          </button>

          {showPlaylistDropdown && (
            <div className="absolute top-11 left-0 w-64 bg-black border border-white/20 rounded-xl p-1.5 z-50">
              <div className="max-h-56 overflow-y-auto space-y-1">
                {playlists.map((pl) => {
                  const isActive = pl.id === activePlaylist?.id;
                  return (
                    <button
                      key={pl.id}
                      onClick={() => {
                        onSelectPlaylist(pl.id);
                        setShowPlaylistDropdown(false);
                      }}
                      data-tv-primary="true"
                      data-tv-zone="header-controls"
                      className={`w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition ${
                        isActive ? 'bg-white/10 text-white' : 'text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <div className="truncate">
                        <div className="font-medium truncate">{pl.name}</div>
                        <div className="text-[11px] text-white/50 font-normal">
                          {[
                            pl.liveCount > 0 ? `${pl.liveCount} Live` : null,
                            pl.movieCount > 0 ? `${pl.movieCount} Movies` : null,
                            pl.seriesCount > 0 ? `${pl.seriesCount} Series` : null,
                          ]
                            .filter(Boolean)
                            .join(' • ') || pl.type.toUpperCase()}
                        </div>
                      </div>
                      {isActive && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Search */}
      <div className="flex items-center">
        <button
          onClick={onOpenSearch}
          data-tv-primary="true"
          data-tv-zone="header-controls"
          className="flex h-9 items-center rounded-xl border border-white/20 px-3 w-64 md:w-96 text-xs text-white/60 hover:bg-white/10 hover:text-white transition"
        >
          <Search className="w-4 h-4 mr-2.5 shrink-0" />
          <span className="truncate">Search channels, movies, or series...</span>
          <span className="ml-auto hidden sm:inline-block font-mono text-[11px] text-white/50">⌘K</span>
        </button>
      </div>

      {/* Clock, layout mode, fullscreen */}
      <div className="flex items-center gap-3">
        <div className="hidden lg:block text-right pr-1">
          <div className="text-xs text-white font-mono tabular-nums">{timeStr}</div>
          <div className="text-[11px] text-white/50">{dateStr}</div>
        </div>

        <div className="hidden sm:flex h-9 items-center gap-0.5 p-0.5 border border-white/20 rounded-xl">
          <button
            onClick={() => onUpdateSettings({ layoutMode: 'grid' })}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className={`p-1.5 rounded-lg transition ${
              settings.layoutMode === 'grid' ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => onUpdateSettings({ layoutMode: 'list' })}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className={`p-1.5 rounded-lg transition ${
              settings.layoutMode === 'list' ? 'bg-white/15 text-white' : 'text-white/50 hover:text-white'
            }`}
            title="List View"
          >
            <List className="w-4 h-4" />
          </button>
        </div>

        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                onClick={toggleFullscreen}
                data-tv-primary="true"
                data-tv-zone="header-controls"
                variant="outline"
                size="icon"
              />
            }
          >
            {isFullscreen ? <Minimize /> : <Maximize />}
          </TooltipTrigger>
          <TooltipContent>{isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}</TooltipContent>
        </Tooltip>

        {onLogout && (
          <Button onClick={onLogout} data-tv-primary="true" data-tv-zone="header-controls" variant="outline" title="Log out">
            <LogOut data-icon="inline-start" />
            <span className="hidden md:inline">Log out</span>
          </Button>
        )}
      </div>
    </header>
  );
};
