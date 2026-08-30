import React, { useState } from 'react';
import { Film, Clapperboard } from 'lucide-react';
import { withHttpsUrl } from '../lib/streamUrl';

interface PosterImageProps {
  src?: string;
  title: string;
  type?: 'movie' | 'series';
  className?: string;
}

const FALLBACK_MOVIE_POSTERS = [
  'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&q=80',
  'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=600&q=80',
  'https://images.unsplash.com/photo-1517604931442-7e0c8ed2963c?w=600&q=80',
  'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600&q=80',
];

export const PosterImage: React.FC<PosterImageProps> = ({
  src,
  title,
  type = 'movie',
  className = '',
}) => {
  const [errorCount, setErrorCount] = useState(0);

  // Deterministic fallback index based on title hash
  const getFallbackUrl = () => {
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
      hash = (hash << 5) - hash + title.charCodeAt(i);
      hash |= 0;
    }
    const idx = Math.abs(hash) % FALLBACK_MOVIE_POSTERS.length;
    return FALLBACK_MOVIE_POSTERS[idx];
  };

  const hasValidUrl = src && typeof src === 'string' && src.trim().length > 5;

  const hasHttpsAlt = Boolean(src && /^http:\/\//i.test(src));
  const httpsSrc = hasHttpsAlt && src ? withHttpsUrl(src) : '';

  if (!hasValidUrl || errorCount >= (hasHttpsAlt ? 3 : 2)) {
    return (
      <div className={`w-full h-full bg-gradient-to-br from-slate-900 via-[#181a29] to-slate-950 flex flex-col items-center justify-center p-4 text-center relative overflow-hidden select-none ${className}`}>
        {/* Background glow circle */}
        <div className="absolute -top-10 -right-10 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl" />
        <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-blue-500/10 rounded-full blur-2xl" />

        <div className="relative z-10 p-3 bg-white/5 border border-white/10 rounded-2xl mb-2 text-amber-400/80 shadow-inner">
          {type === 'movie' ? <Film className="w-8 h-8" /> : <Clapperboard className="w-8 h-8 text-blue-400" />}
        </div>
        <span className="relative z-10 font-bold text-white text-[11px] sm:text-xs line-clamp-3 leading-snug px-1 text-slate-200">
          {title}
        </span>
      </div>
    );
  }

  const currentSrc =
    errorCount === 0
      ? src
      : errorCount === 1 && hasHttpsAlt
        ? httpsSrc
        : getFallbackUrl();

  return (
    <img
      src={currentSrc}
      alt={title}
      loading="lazy"
      onError={() => setErrorCount((prev) => prev + 1)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};
