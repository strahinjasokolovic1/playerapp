import React from 'react';
import { History, Play, Trash2, Clock } from 'lucide-react';
import { RecentlyWatched } from '../types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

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
      <div className="flex items-center justify-between border-b border-white/15 pb-4">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">History</h2>
          </div>
        </div>

        {history.length > 0 && (
          <Button
            onClick={onClearHistory}
            variant="outline"
            size="sm"
          >
            <Trash2 data-icon="inline-start" /> Clear History
          </Button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="flex-1 bg-transparent border border-white/20 rounded-2xl flex flex-col items-center justify-center p-8 text-center">
          <Clock className="w-12 h-12 text-white/30 mb-3" />
          <h3 className="text-lg font-semibold text-white/80">No playback history yet</h3>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto space-y-3 -m-1.5 p-1.5">
          {history.map((item) => (
            <Card
              key={item.id}
              onClick={() => onPlayItem(item)}
              className="group bg-black border border-white/15 hover:border-white rounded-2xl p-3.5 flex items-center justify-between gap-4 cursor-pointer transition"
            >
              <div className="flex items-center gap-3.5 flex-1 min-w-0">
                <img
                  src={item.posterOrLogo}
                  alt=""
                  className="w-12 h-12 object-contain rounded-xl bg-black/60 p-1 border border-white/20 shrink-0 group-hover:scale-105 transition-transform"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="text-[11px] font-medium uppercase tracking-wider"
                    >
                      {item.type}
                    </Badge>
                    <span className="text-[11px] text-white/50">{formatTimeAgo(item.timestamp)}</span>
                  </div>
                  <h4 className="font-semibold text-white text-xs truncate group-hover:text-white transition mt-0.5">
                    {item.title}
                  </h4>
                  {item.subtitle && <p className="text-[11px] text-white/60 truncate">{item.subtitle}</p>}
                </div>
              </div>

              <Play className="w-4 h-4 shrink-0 text-white/60 fill-current" />
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
