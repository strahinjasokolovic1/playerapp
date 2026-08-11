import React, { useState, useMemo } from 'react';
import { Calendar, Play, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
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
      <div className="flex items-center justify-between bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Electronic Program Guide (EPG)</h2>
            <p className="text-xs text-gray-400 mt-0.5">Live timeline schedule for active channels</p>
          </div>
        </div>

        <div className="px-3.5 py-2 rounded-full bg-white/5 border border-white/10 text-xs font-mono font-semibold text-blue-400 flex items-center gap-2">
          <Clock className="w-4 h-4" /> Real-time Sync Active
        </div>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-2 py-1 text-xs text-gray-400 shrink-0 border-b border-white/5 pb-2">
          <div>
            Showing <span className="text-white font-bold">{paginatedChannels.length}</span> of{' '}
            <span className="text-white font-bold">{channels.length}</span> channels
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(1)}
              disabled={currentPage === 1}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition"
            >
              First
            </button>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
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
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition flex items-center gap-1"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setPage(totalPages)}
              disabled={currentPage === totalPages}
              className="px-2.5 py-1 rounded-xl bg-white/5 border border-white/10 text-[11px] text-gray-300 hover:text-white disabled:opacity-30 transition"
            >
              Last
            </button>
          </div>
        </div>
      )}

      {/* EPG Schedule Timeline Table */}
      <div className="flex-1 overflow-x-auto overflow-y-auto bg-[#1a1c2a] border border-white/5 rounded-2xl p-4 scrollbar-thin scrollbar-thumb-white/10 shadow-2xl">
        <div className="min-w-[800px] space-y-3">
          {/* Timeline Header Row */}
          <div className="grid grid-cols-7 gap-3 pb-3 border-b border-white/5 text-xs font-bold font-mono text-gray-400 px-3">
            <div className="col-span-2 text-gray-300 uppercase tracking-wider">Channel Name</div>
            {timeSlots.map((time) => (
              <div key={time} className="text-center text-blue-400">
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
                className="grid grid-cols-7 gap-3 items-center bg-white/5 border border-white/5 hover:border-blue-500/40 p-3 rounded-2xl transition group"
              >
                {/* Channel Header */}
                <div className="col-span-2 flex items-center gap-3">
                  <img
                    src={ch.logo}
                    alt=""
                    loading="lazy"
                    className="w-10 h-10 object-contain rounded-xl bg-black/60 p-1 border border-white/10 shrink-0"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&q=80';
                    }}
                  />
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-white text-xs truncate group-hover:text-blue-400 transition" title={ch.name}>
                      {ch.name}
                    </h4>
                    <span className="text-[10px] text-gray-400 truncate block">{ch.categoryName}</span>
                  </div>
                  <button
                    onClick={() => onPlayChannel(ch)}
                    className="p-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/20 transition shrink-0"
                    title="Play Channel"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                  </button>
                </div>

                {/* Current Program Span */}
                <div className="col-span-3 bg-blue-600/10 border border-blue-500/30 p-2.5 rounded-xl text-xs space-y-1 relative overflow-hidden">
                  <div className="flex items-center justify-between text-blue-300 font-bold truncate">
                    <span>{prog?.title || 'Live Program'}</span>
                    <span className="font-mono text-[10px] text-blue-400">{prog?.startTime || '13:00'}</span>
                  </div>
                  <p className="text-[10px] text-gray-300 line-clamp-1">{prog?.description || 'Broadcasting live TV signal'}</p>
                  {prog?.progress !== undefined && (
                    <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden mt-1">
                      <div className="h-full bg-blue-400 rounded-full" style={{ width: `${prog.progress}%` }} />
                    </div>
                  )}
                </div>

                {/* Next Program Span */}
                <div className="col-span-2 bg-white/5 border border-white/5 p-2.5 rounded-xl text-xs space-y-1">
                  <div className="flex items-center justify-between text-gray-300 font-bold truncate">
                    <span>{nextProg?.title || 'Upcoming Event'}</span>
                    <span className="font-mono text-[10px] text-gray-500">{nextProg?.startTime || '15:00'}</span>
                  </div>
                  <p className="text-[10px] text-gray-500 line-clamp-1">{nextProg?.description || 'Scheduled broadcast'}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
