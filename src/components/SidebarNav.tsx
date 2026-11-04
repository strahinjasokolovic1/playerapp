import React from 'react';
import { Tv, Film, Clapperboard, Calendar, Star, History, FolderSync, Settings } from 'lucide-react';
import { ContentTab, UserProfile } from '../types';
import { Button } from '@/components/ui/button';

interface SidebarNavProps {
  activeTab: ContentTab;
  onSelectTab: (tab: ContentTab) => void;
  favoritesCount: number;
  historyCount: number;
  liveCount: number;
  movieCount: number;
  seriesCount: number;
  userProfile?: UserProfile | null;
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
}) => {
  const navItems: {
    id: ContentTab;
    label: string;
    icon: React.ElementType;
    badge?: number;
  }[] = [
    { id: 'live', label: 'Live TV', icon: Tv, badge: liveCount },
    { id: 'movies', label: 'Movies', icon: Film, badge: movieCount },
    { id: 'series', label: 'Series', icon: Clapperboard, badge: seriesCount },
    { id: 'epg', label: 'TV Guide', icon: Calendar },
    { id: 'favorites', label: 'Favorites', icon: Star, badge: favoritesCount },
    { id: 'history', label: 'History', icon: History, badge: historyCount },
    { id: 'playlists', label: 'Playlists', icon: FolderSync },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <aside className="w-20 md:w-56 bg-black border-r border-white/15 flex flex-col justify-between py-4 px-3 select-none shrink-0">
      <div>
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <Button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                data-tv-primary="true"
                data-tv-autofocus={isActive ? 'true' : undefined}
                data-tv-initial-focus={item.id === 'live' ? 'true' : undefined}
                data-tv-zone="sidebar"
                variant="ghost"
                aria-current={isActive ? 'page' : undefined}
                className={`h-auto w-full justify-start gap-3 rounded-xl border px-3 py-2.5 text-[13px] font-medium ${
                  isActive
                    ? 'border-white bg-white/10 text-white hover:bg-white/10'
                    : 'border-transparent text-white/60 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />

                <span className="hidden md:inline truncate">{item.label}</span>

                {item.badge !== undefined && item.badge > 0 && (
                  <span className="ml-auto hidden font-mono text-[11px] tabular-nums opacity-60 md:inline">
                    {item.badge > 999 ? '999+' : item.badge}
                  </span>
                )}
              </Button>
            );
          })}
        </nav>
      </div>

      <div>
        {userProfile && (
          <div className="hidden md:block border-t border-white/15 px-3 pt-3 min-w-0">
            <p className="text-xs font-medium text-white truncate">{userProfile.name}</p>
            <p className="text-[11px] text-white/50 truncate">{userProfile.email}</p>
          </div>
        )}
      </div>
    </aside>
  );
};
