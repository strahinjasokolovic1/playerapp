import React, { useState, useEffect } from 'react';
import {
  Tv,
  Plus,
  Search,
  Settings,
  Clock,
  LayoutGrid,
  List,
  ChevronDown,
  ShieldCheck,
  Check,
  Sparkles,
  Maximize,
  Minimize,
  LogOut,
  User,
} from 'lucide-react';
import { Playlist, AppSettings, UserProfile } from '../types';

interface NavbarProps {
  playlists: Playlist[];
  activePlaylist: Playlist | null;
  onSelectPlaylist: (playlistId: string) => void;
  onOpenAddPlaylist: () => void;
  onOpenSettings: () => void;
  onOpenSearch: () => void;
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  userProfile?: UserProfile | null;
  onLogout?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  playlists,
  activePlaylist,
  onSelectPlaylist,
  onOpenAddPlaylist,
  onOpenSettings,
  onOpenSearch,
  settings,
  onUpdateSettings,
  userProfile,
  onLogout,
}) => {
  const [timeStr, setTimeStr] = useState('');
  const [dateStr, setDateStr] = useState('');
  const [showPlaylistDropdown, setShowPlaylistDropdown] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.warn('Fullscreen request failed:', err);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch((err) => {
          console.warn('Exit fullscreen failed:', err);
        });
      }
    }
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

  return (
    <header className="h-20 bg-[#0a0b14]/80 backdrop-blur-xl border-b border-white/5 sticky top-0 z-30 px-8 flex items-center justify-between select-none">
      {/* Brand & App Title */}
      <div className="flex items-center gap-6">
        <div>
          <div className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent tracking-tight">
            ASTRA IPTV
          </div>
          <div className="text-[10px] text-blue-500/80 font-bold tracking-widest mt-0.5">
            ULTRA PREVIEW
          </div>
        </div>

        {/* Active Playlist Dropdown */}
        <div className="relative hidden md:block">
          <button
            onClick={() => setShowPlaylistDropdown(!showPlaylistDropdown)}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/5 border border-white/10 hover:bg-white/10 text-xs text-gray-300 font-medium transition"
          >
            <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_#22c55e]" />
            <span className="truncate max-w-[140px]">
              {activePlaylist ? activePlaylist.name : 'No Playlist'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
          </button>

          {showPlaylistDropdown && (
            <div className="absolute top-12 left-0 w-64 bg-[#0a0b14] border border-white/10 rounded-2xl shadow-2xl p-2 z-50 space-y-1 backdrop-blur-2xl">
              <div className="text-[10px] font-bold uppercase tracking-wider text-gray-400 px-3 py-2 border-b border-white/5 flex justify-between">
                <span>Select Playlist</span>
                <span className="text-blue-400">{playlists.length} Available</span>
              </div>

              <div className="max-h-56 overflow-y-auto space-y-1 py-1">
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
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition ${
                        isActive
                          ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 font-bold'
                          : 'text-gray-300 hover:bg-white/5'
                      }`}
                    >
                      <div className="truncate">
                        <div className="font-medium truncate">{pl.name}</div>
                        <div className="text-[10px] text-gray-500 font-normal">
                          {[
                            pl.liveCount > 0 ? `${pl.liveCount} Live` : null,
                            pl.movieCount > 0 ? `${pl.movieCount} Movies` : null,
                            pl.seriesCount > 0 ? `${pl.seriesCount} Series` : null,
                          ]
                            .filter(Boolean)
                            .join(' • ') || pl.type.toUpperCase()}
                        </div>
                      </div>
                      {isActive && <Check className="w-4 h-4 text-blue-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  setShowPlaylistDropdown(false);
                  onOpenAddPlaylist();
                }}
                data-tv-primary="true"
                data-tv-zone="header-controls"
                className="w-full mt-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition shadow-lg shadow-blue-600/20"
              >
                <Plus className="w-3.5 h-3.5" /> Add New Playlist
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center Search Pill */}
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenSearch}
          data-tv-primary="true"
          data-tv-zone="header-controls"
          className="flex items-center bg-white/5 border border-white/10 rounded-full px-4 py-2 w-64 md:w-96 text-xs text-gray-400 hover:bg-white/10 transition group"
        >
          <Search className="w-4 h-4 text-gray-400 group-hover:text-blue-400 transition mr-3 shrink-0" />
          <span className="truncate">Search channels, movies, or series...</span>
          <span className="ml-auto hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/5 text-gray-400 border border-white/10">
            ⌘K
          </span>
        </button>
      </div>

      {/* Right Controls: Digital Clock, Layout Mode, Settings */}
      <div className="flex items-center gap-6">
        {/* Clock */}
        <div className="hidden lg:block text-right">
          <div className="text-xs text-gray-400 font-mono font-medium tracking-wide">{timeStr}</div>
          <div className="text-[10px] text-gray-500 uppercase font-medium">{dateStr}</div>
        </div>

        {/* Layout Toggle Button */}
        <div className="hidden sm:flex items-center p-1 bg-white/5 border border-white/10 rounded-xl">
          <button
            onClick={() => onUpdateSettings({ layoutMode: 'grid' })}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className={`p-1.5 rounded-lg text-gray-400 transition ${
              settings.layoutMode === 'grid' ? 'bg-white/10 text-blue-400' : 'hover:text-white'
            }`}
            title="Grid View"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            onClick={() => onUpdateSettings({ layoutMode: 'list' })}
            data-tv-primary="true"
            data-tv-zone="header-controls"
            className={`p-1.5 rounded-lg text-gray-400 transition ${
              settings.layoutMode === 'list' ? 'bg-white/10 text-blue-400' : 'hover:text-white'
            }`}
            title="List View"
          >
            <List className="w-4 h-4" />
          </button>
        </div>

        {/* Add Playlist Button */}
        <button
          onClick={onOpenAddPlaylist}
          data-tv-primary="true"
          data-tv-zone="header-controls"
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-medium transition-all shadow-lg shadow-blue-600/20 flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">Add Playlist</span>
        </button>

        {/* Fullscreen (F11) Toggle Button */}
        <button
          onClick={toggleFullscreen}
          data-tv-primary="true"
          data-tv-zone="header-controls"
          data-tv-action="app-fullscreen"
          className={`p-2.5 rounded-xl border transition flex items-center gap-1.5 text-xs font-medium ${
            isFullscreen
              ? 'bg-blue-600/30 border-blue-500/60 text-blue-400'
              : 'bg-white/5 hover:bg-white/10 border-white/10 text-gray-300 hover:text-white'
          }`}
          title={isFullscreen ? 'Exit Fullscreen (F11)' : 'Enter Fullscreen (F11)'}
        >
          {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          <span className="hidden xl:inline text-[10px] font-mono font-bold tracking-wider">FULLSCREEN</span>
        </button>

        {/* Settings Button */}
        <button
          onClick={onOpenSettings}
          data-tv-primary="true"
          data-tv-zone="header-controls"
          className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white transition"
          title="App Settings"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* Log Out Button */}
        {onLogout && (
          <button
            onClick={onLogout}
            className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 hover:text-rose-300 transition flex items-center gap-1.5 text-xs font-bold"
            title="Odjavi se / Log Out (Povratak na početni meni)"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden md:inline">Odjavi se</span>
          </button>
        )}
      </div>
    </header>
  );
};
