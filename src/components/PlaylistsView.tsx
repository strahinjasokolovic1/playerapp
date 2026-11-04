import React from 'react';
import { Plus, Check, Trash2, Server, Link as LinkIcon, Sparkles } from 'lucide-react';
import { Playlist } from '../types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

interface PlaylistsViewProps {
  playlists: Playlist[];
  activePlaylistId: string | null;
  onSelectPlaylist: (id: string) => void;
  onDeletePlaylist: (id: string) => void;
  onOpenAddModal: () => void;
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  playlists,
  activePlaylistId,
  onSelectPlaylist,
  onDeletePlaylist,
  onOpenAddModal,
}) => {
  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-6">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/15 pb-4">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">Playlists</h2>
          </div>
        </div>

        <Button
          onClick={onOpenAddModal}
        >
          <Plus data-icon="inline-start" /> Add New Playlist
        </Button>
      </div>

      {/* Playlists Cards Grid */}
      <div className="flex-1 overflow-y-auto flex flex-col gap-4 -m-1.5 p-1.5">
        {playlists.map((pl) => {
          const isActive = pl.id === activePlaylistId;

          return (
            <Card
              key={pl.id}
              className={`group w-full shrink-0 border rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 ${
                isActive
                  ? 'border-white'
                  : 'border-white/15 hover:border-white/30'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {pl.type === 'xtream' ? (
                      <span className="p-2 rounded-xl border border-white/20 text-white">
                        <Server className="w-4 h-4" />
                      </span>
                    ) : pl.type === 'demo' ? (
                      <span className="p-2 rounded-xl border border-white/20 text-white">
                        <Sparkles className="w-4 h-4" />
                      </span>
                    ) : (
                      <span className="p-2 rounded-xl border border-white/20 text-white">
                        <LinkIcon className="w-4 h-4" />
                      </span>
                    )}

                    <div>
                      <h3 className="font-semibold text-white text-sm truncate">{pl.name}</h3>
                      <span className="text-[11px] text-white/60 uppercase tracking-wider font-semibold">
                        {pl.type.toUpperCase()} PLAYLIST
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isActive && (
                      <Badge><Check data-icon="inline-start" /> ACTIVE</Badge>
                    )}
                    {!isActive && (
                      <Button
                        onClick={() => onSelectPlaylist(pl.id)}
                        variant="outline"
                        size="sm"
                        className="whitespace-nowrap"
                      >
                        Switch to Active
                      </Button>
                    )}
                    {pl.type !== 'demo' && (
                      <Button
                        onClick={() => onDeletePlaylist(pl.id)}
                        variant="outline"
                        size="icon"
                        title="Delete Playlist"
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                </div>

                {(pl.liveCount > 0 || pl.movieCount > 0 || pl.seriesCount > 0) && (
                <div className="grid grid-cols-3 gap-2 border border-white/15 p-3 rounded-xl text-center text-xs mt-4">
                  {pl.liveCount > 0 && (
                  <div>
                    <span className="text-[11px] text-white/60 uppercase block font-semibold">Live</span>
                    <span className="text-white font-semibold">{pl.liveCount}</span>
                  </div>
                  )}
                  {pl.movieCount > 0 && (
                  <div>
                    <span className="text-[11px] text-white/60 uppercase block font-semibold">Movies</span>
                    <span className="text-white font-semibold">{pl.movieCount}</span>
                  </div>
                  )}
                  {pl.seriesCount > 0 && (
                  <div>
                    <span className="text-[11px] text-white/60 uppercase block font-semibold">Series</span>
                    <span className="text-white font-semibold">{pl.seriesCount}</span>
                  </div>
                  )}
                </div>
                )}

                {/* Details info */}
                {pl.credentials && (
                  <div className="text-[11px] font-mono text-white/60 space-y-1 p-2.5 rounded-xl border border-white/15 mt-3">
                    <div className="truncate">Host: {pl.credentials.serverUrl}</div>
                    <div className="truncate">User: {pl.credentials.username}</div>
                    <div>Expiration: {pl.expirationDate || 'Active'}</div>
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
