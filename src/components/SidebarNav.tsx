import React from 'react';
import {
  Tv,
  Film,
  Clapperboard,
  Calendar,
  Star,
  History,
  FolderSync,
  Settings,
  Sparkles,
  LogOut,
  User,
} from 'lucide-react';
import { ContentTab, UserProfile } from '../types';

interface SidebarNavProps {
  activeTab: ContentTab;
  onSelectTab: (tab: ContentTab) => void;
  favoritesCount: number;
  historyCount: number;
  liveCount: number;
  movieCount: number;
  seriesCount: number;
  userProfile?: UserProfile | null;
  onLogout?: () => void;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onSelectTab,
  favoritesCount,
  historyCount,
  liveCount,
  movieCount,
  seriesCount,
  userProfile,
  onLogout,
}) => {
  const navItems: {
    id: ContentTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
    color: string;
  }[] = [
    { id: 'live', label: 'Live TV', icon: Tv, badge: liveCount, color: 'text-rose-500' },
    { id: 'movies', label: 'Movies VOD', icon: Film, badge: movieCount, color: 'text-amber-500' },
    { id: 'series', label: 'TV Series', icon: Clapperboard, badge: seriesCount, color: 'text-indigo-400' },
    { id: 'epg', label: 'EPG Guide', icon: Calendar, color: 'text-cyan-400' },
    { id: 'favorites', label: 'Favorites', icon: Star, badge: favoritesCount, color: 'text-amber-400' },
    { id: 'history', label: 'Catch-up & History', icon: History, badge: historyCount, color: 'text-emerald-400' },
    { id: 'playlists', label: 'Playlist Manager', icon: FolderSync, color: 'text-purple-400' },
    { id: 'settings', label: 'Settings & PIN', icon: Settings, color: 'text-slate-400' },
  ];

  return (
    <aside className="w-20 md:w-64 bg-[#0a0b14] border-r border-white/5 flex flex-col justify-between py-6 px-3 select-none shrink-0">
      <div className="space-y-6">
        <div className="px-3 hidden md:flex items-center justify-between">
          <p className="text-[10px] font-bold uppercase tracking-widest text-blue-500/80">Navigation Menu</p>
          {userProfile && (
            <span className="text-[10px] font-mono font-medium text-gray-400 truncate max-w-[100px]">
              {userProfile.name}
            </span>
          )}
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                data-tv-primary="true"
                data-tv-autofocus={isActive ? 'true' : undefined}
                data-tv-initial-focus={item.id === 'live' ? 'true' : undefined}
                data-tv-zone="sidebar"
                className={`w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-xs font-medium transition group relative focus:outline-none focus:ring-4 focus:ring-blue-500 focus:bg-blue-600/30 focus:text-white ${
                  isActive
                    ? 'bg-blue-600/10 border-l-2 border-blue-500 text-blue-400 font-bold'
                    : 'border-l-2 border-transparent text-gray-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon
                  className={`w-5 h-5 shrink-0 transition-colors ${
                    isActive ? 'text-blue-400' : 'text-gray-400 group-hover:text-white'
                  }`}
                />

                <span className="hidden md:inline truncate">{item.label}</span>

                {item.badge !== undefined && item.badge > 0 && (
                  <span
                    className={`ml-auto hidden md:inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      isActive ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30' : 'bg-white/5 text-gray-500'
                    }`}
                  >
                    {item.badge > 999 ? '999+' : item.badge}
                  </span>
                )}
              </button>
            );
          })}

          {/* Log Out Option in Main Menu */}
          {onLogout && (
            <button
              onClick={onLogout}
              data-tv-primary="true"
              data-tv-zone="sidebar"
              className="w-full flex items-center gap-3.5 px-3.5 py-3 rounded-xl text-xs font-bold transition group relative border-l-2 border-transparent text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 focus:outline-none focus:ring-4 focus:ring-rose-500 focus:bg-rose-600/30 focus:text-white mt-4"
              title="Odjavi se / Log Out (Povratak na početni ekran)"
            >
              <LogOut className="w-5 h-5 shrink-0 text-rose-400 group-hover:text-rose-300" />
              <span className="hidden md:inline truncate">Odjavi se / Log Out</span>
            </button>
          )}
        </nav>
      </div>

      {/* User Info & TV Remote Navigation Badge */}
      <div className="space-y-3">
        {userProfile && (
          <div className="p-3 bg-white/5 border border-white/10 rounded-xl hidden md:flex items-center justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-blue-600/30 border border-blue-500/40 flex items-center justify-center shrink-0">
                <User className="w-4 h-4 text-blue-400" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{userProfile.name}</p>
                <p className="text-[10px] text-gray-400 truncate">{userProfile.email}</p>
              </div>
            </div>
            {onLogout && (
              <button
                onClick={onLogout}
                data-tv-skip="true"
                className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 transition shrink-0"
                title="Odjavi se"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        <div className="p-3.5 bg-blue-600/10 rounded-xl border border-blue-500/20 hidden md:block space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-blue-400">
            <Sparkles className="w-4 h-4 text-blue-400" />
            <span>Tizen Smart TV Mode</span>
          </div>
          <p className="text-[10px] text-gray-300 font-mono leading-tight">
            • 4-Way Arrow DPAD Navigation<br />
            • TV Back Key (10009 / Esc)<br />
            • CH ▲ / CH ▼ Channel Swap
          </p>
        </div>
      </div>
    </aside>
  );
};
