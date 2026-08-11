import React from 'react';
import { History, Play, Trash2, Clock, Tv, Film } from 'lucide-react';
import { RecentlyWatched } from '../types';

interface HistoryViewProps {
  history: RecentlyWatched[];
  onPlayItem: (item: RecentlyWatched) => void;
  onClearHistory: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ history, onPlayItem, onClearHistory }) => {
  const formatTimeAgo = (ts: number) => {
    const secs = Math.floor((Date.now() - ts) / 1000);
    if (secs < 60) return 'Just now';
    if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
    if (secs < 86400) return `${Math.floor(secs / 3600)} hours ago`;
    return `${Math.floor(secs / 86400)} days ago`;
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-6">
      {/* Header */}
      <div className="flex items-center justify-between bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <History className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Recently Watched & Resume</h2>
            <p className="text-xs text-gray-400 mt-0.5">{history.length} recently accessed channels, movies, and episodes</p>
          </div>
        </div>

        {history.length > 0 && (
          <button
            onClick={onClearHistory}
            className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-rose-600/20 hover:border-rose-500 text-gray-300 hover:text-rose-400 text-xs font-medium flex items-center gap-1.5 transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear History
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="flex-1 bg-white/5 border border-white/10 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Clock className="w-12 h-12 text-gray-600 mb-3" />
          <h3 className="text-lg font-bold text-gray-300">No playback history yet</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">
            Streams you play will automatically appear here so you can easily resume watching!
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 scrollbar-thin scrollbar-thumb-white/10">
          {history.map((item) => (
            <div
              key={item.id}
              onClick={() => onPlayItem(item)}
              className="group bg-[#1a1c2a] border border-white/5 hover:border-blue-500/40 rounded-2xl p-3.5 flex items-center justify-between gap-4 cursor-pointer transition shadow-xl"
            >
              <div className="flex items-center gap-3.5 flex-1 min-w-0">
                <img
                  src={item.posterOrLogo}
                  alt=""
                  className="w-12 h-12 object-contain rounded-xl bg-black/60 p-1 border border-white/10 shrink-0 group-hover:scale-105 transition-transform"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        item.type === 'live'
                          ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                          : item.type === 'movie'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                      }`}
                    >
                      {item.type}
                    </span>
                    <span className="text-[10px] text-gray-500">{formatTimeAgo(item.timestamp)}</span>
                  </div>
                  <h4 className="font-bold text-white text-xs truncate group-hover:text-blue-400 transition mt-0.5">
                    {item.title}
                  </h4>
                  {item.subtitle && <p className="text-[10px] text-gray-400 truncate">{item.subtitle}</p>}
                </div>
              </div>

              <button className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center gap-1.5 shadow-lg shadow-blue-600/20 shrink-0">
                <Play className="w-3.5 h-3.5 fill-white" /> Resume Stream
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
