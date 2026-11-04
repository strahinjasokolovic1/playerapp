import React, { useState, useMemo } from 'react';
import { Play, ChevronLeft, ChevronRight } from 'lucide-react';
import { Channel } from '../types';

interface EpgGuideViewProps {
  channels: Channel[];
  onPlayChannel: (channel: Channel) => void;
}

const ITEMS_PER_PAGE = 30;

export const EpgGuideView: React.FC<EpgGuideViewProps> = ({ channels, onPlayChannel }) => {
  const timeSlots = ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  const [page, setPage] = useState<number>(1);

  const totalPages = Math.ceil(channels.length / ITEMS_PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);

  const paginatedChannels = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return channels.slice(start, start + ITEMS_PER_PAGE);
  }, [channels, currentPage]);

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/15 pb-4 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">TV Guide</h2>
          </div>
        </div>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-white/60 shrink-0 border-b border-white/15 pb-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition"
            >
              First
            </button>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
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
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPage(totalPages)}
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-transparent border border-white/20 text-[11px] text-white/80 hover:text-white disabled:opacity-30 transition"
            >
              Last
            </button>
          </div>
        </div>
      )}

      {/* EPG Schedule Timeline Table */}
      <div className="flex-1 overflow-x-auto overflow-y-auto border border-white/15 rounded-2xl p-4">
        <div className="min-w-[800px] space-y-3">
          {/* Timeline Header Row */}
          <div className="grid grid-cols-7 gap-3 pb-3 border-b border-white/15 text-xs font-semibold font-mono text-white/60 px-3">
            <div className="col-span-2 text-white/80 uppercase tracking-wider">Channel Name</div>
            {timeSlots.map((time) => (
              <div key={time} className="text-center text-white/60">
                {time}
              </div>
            ))}
          </div>

          {/* Channel Schedule Rows */}
          {paginatedChannels.map((ch) => {
            const prog = ch.currentProgram;
            const nextProg = ch.nextProgram;

            return (
              <div
                key={ch.id}
                className="grid grid-cols-7 gap-3 items-center bg-transparent border border-white/15 hover:border-white p-3 rounded-2xl transition group"
              >
                {/* Channel Header */}
                <div className="col-span-2 flex items-center gap-3">
                  <img
                    src={ch.logo}
                    alt=""
                    loading="lazy"
                    className="w-10 h-10 object-contain rounded-xl bg-black/60 p-1 border border-white/20 shrink-0"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&q=80';
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-semibold text-white text-xs truncate group-hover:text-white transition" title={ch.name}>
                      {ch.name}
                    </h4>
                    <span className="text-[11px] text-white/60 truncate block">{ch.categoryName}</span>
                  </div>
                  <button
                    onClick={() => onPlayChannel(ch)}
                    className="p-2 rounded-xl bg-white hover:bg-white/85 text-black transition shrink-0"
                    title="Play Channel"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </button>
                </div>

                {/* Current Program Span */}
                <div className="col-span-3 bg-white/10 border border-white/40 p-2.5 rounded-xl text-xs space-y-1 relative overflow-hidden">
                  <div className="flex items-center justify-between text-white font-semibold truncate">
                    <span>{prog?.title || 'Live Program'}</span>
                    <span className="font-mono text-[11px] text-white">{prog?.startTime || '13:00'}</span>
                  </div>
                  <p className="text-[11px] text-white/80 line-clamp-1">{prog?.description || 'Broadcasting live TV signal'}</p>
                  {prog?.progress !== undefined && (
                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden mt-1">
                      <div className="h-full bg-white rounded-full" style={{ width: `${prog.progress}%` }} />
                    </div>
                  )}
                </div>

                {/* Next Program Span */}
                <div className="col-span-2 bg-transparent border border-white/15 p-2.5 rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between text-white/80 font-semibold truncate">
                    <span>{nextProg?.title || 'Upcoming Event'}</span>
                    <span className="font-mono text-[11px] text-white/50">{nextProg?.startTime || '15:00'}</span>
                  </div>
                  <p className="text-[11px] text-white/50 line-clamp-1">{nextProg?.description || 'Scheduled broadcast'}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
