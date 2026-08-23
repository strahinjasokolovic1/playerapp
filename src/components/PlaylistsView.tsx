import React from 'react';
import { FolderSync, Plus, Check, Trash2, Server, Link as LinkIcon, Sparkles, RefreshCw } from 'lucide-react';
import { Playlist } from '../types';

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
      <div className="flex items-center justify-between bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <FolderSync className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Playlists</h2>
            <p className="text-xs text-gray-400 mt-0.5">Xtream and M3U playlists</p>
          </div>
        </div>

        <button
          onClick={onOpenAddModal}
          className="px-4 py-2.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center gap-2 shadow-lg shadow-blue-600/20 transition"
        >
          <Plus className="w-4 h-4" /> Add New Playlist
        </button>
      </div>

      {/* Playlists Cards Grid */}
      <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pr-1 scrollbar-thin scrollbar-thumb-white/10">
        {playlists.map((pl) => {
          const isActive = pl.id === activePlaylistId;

          return (
            <div
              key={pl.id}
              className={`group bg-[#1a1c2a] border rounded-2xl p-5 flex flex-col justify-between transition-all duration-200 ${
                isActive
                  ? 'border-blue-500/80 shadow-2xl shadow-blue-500/10'
                  : 'border-white/5 hover:border-white/20'
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2.5">
                    {pl.type === 'xtream' ? (
                      <span className="p-2 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400">
                        <Server className="w-4 h-4" />
                      </span>
                    ) : pl.type === 'demo' ? (
                      <span className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                        <Sparkles className="w-4 h-4" />
                      </span>
                    ) : (
                      <span className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
                        <LinkIcon className="w-4 h-4" />
                      </span>
                    )}

                    <div>
                      <h3 className="font-bold text-white text-sm truncate">{pl.name}</h3>
                      <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">
                        {pl.type.toUpperCase()} PLAYLIST
                      </span>
                    </div>
                  </div>

                  {isActive && (
                    <span className="px-3 py-1 rounded-full bg-blue-600 text-white font-bold text-[10px] flex items-center gap-1 shadow-md">
                      <Check className="w-3 h-3" /> ACTIVE
                    </span>
                  )}
                </div>

                {(pl.liveCount > 0 || pl.movieCount > 0 || pl.seriesCount > 0) && (
                <div className="grid grid-cols-3 gap-2 bg-black/40 border border-white/5 p-3 rounded-xl text-center text-xs mb-4">
                  {pl.liveCount > 0 && (
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase block font-bold">Live</span>
                    <span className="text-blue-400 font-extrabold">{pl.liveCount}</span>
                  </div>
                  )}
                  {pl.movieCount > 0 && (
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase block font-bold">Movies</span>
                    <span className="text-amber-400 font-extrabold">{pl.movieCount}</span>
                  </div>
                  )}
                  {pl.seriesCount > 0 && (
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase block font-bold">Series</span>
                    <span className="text-indigo-400 font-extrabold">{pl.seriesCount}</span>
                  </div>
                  )}
                </div>
                )}

                {/* Details info */}
                {pl.credentials && (
                  <div className="text-[10px] font-mono text-gray-400 space-y-1 bg-black/30 p-2.5 rounded-xl border border-white/5 mb-4">
                    <div className="truncate">Host: {pl.credentials.serverUrl}</div>
                    <div className="truncate">User: {pl.credentials.username}</div>
                    <div>Expiration: {pl.expirationDate || 'Active'}</div>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-3 border-t border-white/5">
                {!isActive ? (
                  <button
                    onClick={() => onSelectPlaylist(pl.id)}
                    className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-1.5 shadow-md transition"
                  >
                    Switch to Active
                  </button>
                ) : (
                  <button
                    disabled
                    className="flex-1 py-2.5 rounded-xl bg-white/5 text-gray-400 font-medium text-xs text-center cursor-default border border-white/5"
                  >
                    Currently Loaded
                  </button>
                )}

                {pl.type !== 'demo' && (
                  <button
                    onClick={() => onDeletePlaylist(pl.id)}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-rose-600 text-gray-400 hover:text-white transition border border-white/5"
                    title="Delete Playlist"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
