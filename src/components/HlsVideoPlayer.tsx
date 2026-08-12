import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  PictureInPicture2,
  Settings,
  ChevronLeft,
  ChevronRight,
  Tv,
  Star,
  Info,
  RotateCcw,
  SkipForward,
  SkipBack,
  X,
  ListVideo,
  ShieldAlert,
  ExternalLink,
  Copy,
  Check,
} from 'lucide-react';
import { Channel, Movie, Episode, AspectRatioOption } from '../types';
import { buildApiUrl } from '../lib/api';
import {
  isBackKey,
  isChannelUpKey,
  isChannelDownKey,
  isMediaFastForwardKey,
  isMediaPlayPauseKey,
  isMediaRewindKey,
  registerTizenKeys,
} from '../utils/tizen';

interface HlsVideoPlayerProps {
  item: Channel | Movie | Episode;
  title: string;
  subtitle?: string;
  logoOrPoster?: string;
  onClose: () => void;
  onNextChannel?: () => void;
  onPrevChannel?: () => void;
  isLive?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  useProxy?: boolean;
  channelList?: Channel[];
  onSelectChannelFromList?: (ch: Channel) => void;
  initialProgressSeconds?: number;
  onSaveProgress?: (seconds: number) => void;
}

export const HlsVideoPlayer: React.FC<HlsVideoPlayerProps> = ({
  item,
  title,
  subtitle,
  logoOrPoster,
  onClose,
  onNextChannel,
  onPrevChannel,
  isLive = false,
  isFavorite = false,
  onToggleFavorite,
  useProxy = false,
  channelList = [],
  onSelectChannelFromList,
  initialProgressSeconds = 0,
  onSaveProgress,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioOption>('auto');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showChannelDrawer, setShowChannelDrawer] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [qualityLevels, setQualityLevels] = useState<{ id: number; name: string }[]>([]);
  const [currentQuality, setCurrentQuality] = useState<number>(-1);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showExternalOptions, setShowExternalOptions] = useState(false);

  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [forceProxy, setForceProxy] = useState<boolean>(false);
  const [useDirectUrl, setUseDirectUrl] = useState<boolean>(false);

  // Prefer direct URLs for progressive VOD files. Proxy remains useful for live/HLS playlists.
  const getStreamUrl = (url: string) => {
    if (!url) return '';
    if (useDirectUrl) return url;

    const lowerUrl = url.toLowerCase();
    const isHttp = lowerUrl.startsWith('http://');
    const isSegmentedStream = lowerUrl.includes('.m3u8') || lowerUrl.includes('.ts');
    const isProgressiveVod =
      lowerUrl.includes('.mp4') ||
      lowerUrl.includes('.mkv') ||
      lowerUrl.includes('.avi') ||
      lowerUrl.includes('.mov');

    if (forceProxy || useProxy || isSegmentedStream || (isLive && isHttp && !isProgressiveVod)) {
      return buildApiUrl(`/api/proxy/stream?url=${encodeURIComponent(url)}`);
    }

    return url;
  };

  const finalStreamUrl = getStreamUrl(item.streamUrl);
  const externalPlayerUrl = useDirectUrl ? item.streamUrl : finalStreamUrl;
  const directStreamUrl = item.streamUrl;
  const proxiedStreamUrl = buildApiUrl(`/api/proxy/stream?url=${encodeURIComponent(item.streamUrl)}`);
  const shouldAutoNavigateDirect =
    window.location.protocol === 'https:' &&
    directStreamUrl.startsWith('http://') &&
    !useDirectUrl;

  const getVlcUrl = (url: string) => `vlc://${url}`;

  const getIntentUrl = (url: string) => {
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      return url;
    }

    const normalized = url.replace(/^https?:\/\//, '');
    const scheme = url.startsWith('https://') ? 'https' : 'http';
    return `intent://${normalized}#Intent;scheme=${scheme};package=org.videolan.vlc;end`;
  };

  const handleOpenExternal = (url = externalPlayerUrl) => {
    const ua = navigator.userAgent.toLowerCase();
    const isAndroid = ua.includes('android');
    const target = isAndroid ? getIntentUrl(url) : getVlcUrl(url);
    window.location.href = target;
  };

  const handleCopyStreamUrl = async (url = externalPlayerUrl) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.warn('Could not copy stream URL:', error);
    }
  };

  const handleOpenBrowserUrl = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Helper for safe video play without unhandled promise rejections
  const safePlay = (video: HTMLVideoElement) => {
    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch((err: any) => {
        if (err.name === 'AbortError' || err.name === 'NotAllowedError') {
          // Play request was interrupted by pause, load, or browser policy
          return;
        }
        console.warn('Playback error:', err);
      });
    }
  };

  useEffect(() => {
    if (!shouldAutoNavigateDirect) return;

    sessionStorage.setItem('dino_last_app_url', window.location.href);
    window.location.assign(directStreamUrl);
  }, [directStreamUrl, shouldAutoNavigateDirect]);

  // Initialize Video & HLS with dual-engine fallback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !finalStreamUrl || shouldAutoNavigateDirect) return;

    setIsLoading(true);
    setHasError(false);
    setErrorMessage('');

    // Track tried engines to prevent infinite loops
    let hlsTried = false;
    let nativeTried = false;

    // Clean up previous HLS instance & video source
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    try {
      video.pause();
    } catch (e) {
      // ignore
    }

    const isHlsUrl =
      item.streamUrl.includes('.m3u8') ||
      (item as Channel).streamType === 'hls' ||
      isLive ||
      finalStreamUrl.includes('.m3u8');

    const initNativePlayer = () => {
      nativeTried = true;
      video.src = finalStreamUrl;

      let started = false;
      const removeListeners = () => {
        video.removeEventListener('loadedmetadata', handleCanPlay);
        video.removeEventListener('canplay', handleCanPlay);
        video.removeEventListener('error', handleError);
      };

      const handleCanPlay = () => {
        if (started) return;
        started = true;
        removeListeners();

        setIsLoading(false);
        setIsPlaying(true);
        if (initialProgressSeconds > 0 && !isLive) {
          try {
            video.currentTime = initialProgressSeconds;
          } catch (e) {
            console.warn('Could not set initial seek time:', e);
          }
        }
        safePlay(video);
      };

      const handleError = () => {
        if (started) return;
        console.warn('Native video player error on:', finalStreamUrl);
        removeListeners();

        if (Hls.isSupported() && !hlsTried) {
          console.log('Attempting HLS.js fallback...');
          initHlsPlayer();
        } else {
          setHasError(true);
          setErrorMessage('Greška pri konekciji sa strimom. Proverite IPTV nalog ili izaberite "Direktan Strim Link".');
          setIsLoading(false);
        }
      };

      video.addEventListener('loadedmetadata', handleCanPlay);
      video.addEventListener('canplay', handleCanPlay);
      video.addEventListener('error', handleError);
    };

    const initHlsPlayer = () => {
      hlsTried = true;
      if (!Hls.isSupported()) {
        initNativePlayer();
        return;
      }

      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 90,
        maxBufferLength: 30,
        maxMaxBufferLength: 600,
        manifestLoadingTimeOut: 45000,
        levelLoadingTimeOut: 45000,
        fragLoadingTimeOut: 45000,
        manifestLoadingMaxRetry: 4,
        levelLoadingMaxRetry: 4,
        fragLoadingMaxRetry: 4,
      });

      hlsRef.current = hls;
      hls.loadSource(finalStreamUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        setIsLoading(false);
        const levels = data.levels.map((level, idx) => ({
          id: idx,
          name: level.height ? `${level.height}p` : `Level ${idx + 1}`,
        }));
        setQualityLevels(levels);

        if (initialProgressSeconds > 0 && !isLive) {
          try {
            video.currentTime = initialProgressSeconds;
          } catch (e) {
            console.warn('Could not set seek time:', e);
          }
        }

        safePlay(video);
      });

      let hlsRetryCount = 0;
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              if (hlsRetryCount < 2) {
                hlsRetryCount++;
                console.warn(`HLS Network error, retrying ${hlsRetryCount}/2...`);
                hls.startLoad();
              } else {
                hls.destroy();
                hlsRef.current = null;
                if (!nativeTried) {
                  console.log('HLS failed, trying native video player fallback...');
                  initNativePlayer();
                } else {
                  setHasError(true);
                  setErrorMessage('Neuspešno učitavanje strima. Proverite pristup IPTV serveru ili prebacite na direktan link.');
                  setIsLoading(false);
                }
              }
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              console.warn('HLS Media error, attempting recovery...');
              hls.recoverMediaError();
              break;
            default:
              hls.destroy();
              hlsRef.current = null;
              if (!nativeTried) {
                console.log('HLS fatal error, trying native video player fallback...');
                initNativePlayer();
              } else {
                setHasError(true);
                setErrorMessage('Neuspešno učitavanje strima. Proverite pristup IPTV serveru ili prebacite na direktan link.');
                setIsLoading(false);
              }
              break;
          }
        }
      });
    };

    if (isHlsUrl) {
      initHlsPlayer();
    } else {
      initNativePlayer();
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [finalStreamUrl, item.streamUrl, forceProxy, useDirectUrl, shouldAutoNavigateDirect]);

  // Video event handlers
  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    if (isLoading) setIsLoading(false);
    setCurrentTime(videoRef.current.currentTime);
    setDuration(videoRef.current.duration || 0);

    if (onSaveProgress && !isLive && videoRef.current.currentTime > 5) {
      onSaveProgress(Math.floor(videoRef.current.currentTime));
    }
  };

  const handleTogglePlay = () => {
    const video = videoRef.current;
    if (!video) return;

    if (isPlaying) {
      video.pause();
      setIsPlaying(false);
    } else {
      safePlay(video);
      setIsPlaying(true);
    }
  };

  const handleToggleMute = () => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
      setIsMuted(val === 0);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const handleSkip = (seconds: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, Math.min(videoRef.current.currentTime + seconds, duration));
    }
  };

  const handleToggleFullscreen = () => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch((err) => console.error(err));
      setIsFullscreen(true);
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  const handleTogglePip = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleMouseMove = () => {
    setShowControls(true);
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current);
    }
    controlsTimeoutRef.current = setTimeout(() => {
      if (isPlaying && !showChannelDrawer && !showSettingsMenu) {
        setShowControls(false);
      }
    }, 4000);
  };

  // Keyboard navigation shortcuts for Smart TV Remote (Tizen / webOS)
  useEffect(() => {
    registerTizenKeys();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (showChannelDrawer) {
          setShowChannelDrawer(false);
        } else if (showSettingsMenu) {
          setShowSettingsMenu(false);
        } else {
          onClose();
        }
        return;
      }

      if (isLive) {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || isChannelUpKey(e)) {
          if (!showChannelDrawer && !showSettingsMenu && onNextChannel) {
            e.preventDefault();
            e.stopPropagation();
            onNextChannel();
            return;
          }
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || isChannelDownKey(e)) {
          if (!showChannelDrawer && !showSettingsMenu && onPrevChannel) {
            e.preventDefault();
            e.stopPropagation();
            onPrevChannel();
            return;
          }
        }
      } else {
        if (e.key === 'ArrowRight' || isMediaFastForwardKey(e)) {
          e.preventDefault();
          handleSkip(10);
        } else if (e.key === 'ArrowLeft' || isMediaRewindKey(e)) {
          e.preventDefault();
          handleSkip(-10);
        }
      }

      if (e.key === ' ' || e.key === 'k' || isMediaPlayPauseKey(e)) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'f') {
        handleToggleFullscreen();
      } else if (e.key === 'm') {
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isPlaying, isLive, showChannelDrawer, showSettingsMenu, onNextChannel, onPrevChannel]);

  const cycleAspectRatio = () => {
    const options: AspectRatioOption[] = ['auto', '16:9', '4:3', 'fill', 'zoom'];
    const idx = options.indexOf(aspectRatio);
    const next = options[(idx + 1) % options.length];
    setAspectRatio(next);
  };

  const getAspectRatioClass = () => {
    switch (aspectRatio) {
      case '16:9':
        return 'aspect-video object-contain';
      case '4:3':
        return 'aspect-[4/3] object-contain';
      case 'fill':
        return 'w-full h-full object-fill';
      case 'zoom':
        return 'w-full h-full object-cover';
      case 'auto':
      default:
        return 'w-full h-full object-contain';
    }
  };

  const formatTime = (secs: number) => {
    if (isNaN(secs) || secs < 0) return '00:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = Math.floor(secs % 60);
    if (h > 0) {
      return `${h}:${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-between overflow-hidden select-none font-sans"
    >
      {/* Video Canvas */}
      <div className="relative w-full h-full flex items-center justify-center bg-black">
        <video
          ref={videoRef}
          onTimeUpdate={handleTimeUpdate}
          onPlaying={() => {
            setIsLoading(false);
            setIsPlaying(true);
          }}
          onPlay={() => {
            setIsLoading(false);
            setIsPlaying(true);
          }}
          onCanPlay={() => setIsLoading(false)}
          onWaiting={() => setIsLoading(true)}
          onEnded={() => setIsPlaying(false)}
          onClick={handleTogglePlay}
          className={`max-h-full max-w-full ${getAspectRatioClass()}`}
          playsInline
        />

        {/* Loading Spinner */}
        {isLoading && (
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-4 text-white z-10">
            <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
            <div className="text-lg font-medium tracking-wide flex items-center gap-2">
              <Tv className="w-5 h-5 text-blue-400 animate-pulse" /> Loading Stream...
            </div>
            {logoOrPoster && (
              <img src={logoOrPoster} alt="" className="w-16 h-16 object-contain rounded-lg border border-white/10" />
            )}
          </div>
        )}

        {/* Stream Error Display */}
        {hasError && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white z-20">
            <ShieldAlert className="w-16 h-16 text-rose-500 mb-3 animate-pulse" />
            <h3 className="text-2xl font-bold text-rose-400">Greška pri konekciji strima</h3>
            <p className="text-slate-300 max-w-md mt-2 text-sm">{errorMessage}</p>
            <div className="flex flex-wrap justify-center gap-3 mt-6">
              <button
                onClick={() => {
                  setHasError(false);
                  setIsLoading(true);
                  if (videoRef.current) videoRef.current.load();
                }}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium flex items-center gap-2 transition shadow-lg shadow-blue-600/30"
              >
                <RotateCcw className="w-4 h-4" /> Osveži Strim (Retry)
              </button>
              <button
                onClick={() => {
                  setUseDirectUrl(!useDirectUrl);
                  setHasError(false);
                  setIsLoading(true);
                }}
                className="px-5 py-2.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 border border-amber-500/40 rounded-xl font-medium transition"
              >
                {useDirectUrl ? 'Koristi Proxy Server' : 'Direktan Strim Link'}
              </button>
              <button
                onClick={() => {
                  setForceProxy(!forceProxy);
                  setHasError(false);
                  setIsLoading(true);
                }}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-medium transition"
              >
                {forceProxy ? 'Automatski Režim' : 'Forsiraj Stream Proxy'}
              </button>
              <button
                onClick={() => setShowExternalOptions(true)}
                className="px-5 py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 rounded-xl font-medium flex items-center gap-2 transition"
              >
                <ExternalLink className="w-4 h-4" /> Open Externally
              </button>
              <button
                onClick={() => handleCopyStreamUrl()}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-medium flex items-center gap-2 transition"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied Stream URL' : 'Copy Stream URL'}
              </button>
              <button
                onClick={onClose}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-medium transition"
              >
                Zatvori Plejer
              </button>
            </div>
          </div>
        )}

        {/* Stream Stats Overlay */}
        {showStats && (
          <div className="absolute top-20 left-6 bg-slate-900/90 backdrop-blur-md border border-slate-700/60 p-4 rounded-xl text-xs text-slate-200 space-y-1.5 z-30 shadow-2xl">
            <div className="font-bold text-blue-400 border-b border-slate-700 pb-1 flex justify-between gap-4">
              <span>STREAM DIAGNOSTICS</span>
              <button onClick={() => setShowStats(false)} className="text-slate-400 hover:text-white">
                ✕
              </button>
            </div>
            <div>Resolution: {videoRef.current?.videoWidth || '1920'}x{videoRef.current?.videoHeight || '1080'}</div>
            <div>Duration: {isLive ? 'LIVE Broadcast' : formatTime(duration)}</div>
            <div>Aspect Ratio: {aspectRatio.toUpperCase()}</div>
            <div className="truncate max-w-xs text-slate-400">URL: {item.streamUrl}</div>
          </div>
        )}

        {/* Top Control Bar */}
        <div
          className={`absolute top-0 left-0 right-0 p-6 bg-gradient-to-b from-black/90 via-black/50 to-transparent flex items-center justify-between transition-opacity duration-300 z-20 ${
            showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-4">
            <button
              onClick={onClose}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 border border-rose-400/50 text-white font-bold text-xs shadow-xl transition focus:ring-4 focus:ring-rose-400"
              title="Close Player (TV Back / Esc)"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>Nazad / Back</span>
            </button>

            {logoOrPoster && (
              <img
                src={logoOrPoster}
                alt=""
                className="w-12 h-12 object-contain rounded-lg border border-white/10 bg-slate-900 p-1 hidden sm:block"
              />
            )}

            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-white tracking-wide">{title}</h2>
                {isLive && (
                  <span className="px-2 py-0.5 text-xs font-bold bg-rose-600 text-white rounded-md uppercase tracking-wider animate-pulse">
                    LIVE
                  </span>
                )}
              </div>
              {subtitle && <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* TV Channel Up / Down Quick Buttons for Remote */}
            {isLive && (
              <div className="flex items-center gap-1.5 bg-slate-900/80 border border-slate-700/80 p-1 rounded-xl">
                {onPrevChannel && (
                  <button
                    onClick={onPrevChannel}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1 transition"
                    title="Channel Down (CH- / ▼)"
                  >
                    <span>CH ▼</span>
                  </button>
                )}
                {onNextChannel && (
                  <button
                    onClick={onNextChannel}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1 transition"
                    title="Channel Up (CH+ / ▲)"
                  >
                    <span>CH ▲</span>
                  </button>
                )}
              </div>
            )}

            {isLive && channelList.length > 0 && (
              <button
                onClick={() => setShowChannelDrawer(!showChannelDrawer)}
                className={`px-3.5 py-2 rounded-lg border flex items-center gap-2 text-xs font-medium transition shadow-md ${
                  showChannelDrawer
                    ? 'bg-blue-600 border-blue-500 text-white'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <ListVideo className="w-4 h-4 text-blue-400" /> Channel List
              </button>
            )}

            {onToggleFavorite && (
              <button
                onClick={onToggleFavorite}
                className={`p-2.5 rounded-lg border transition ${
                  isFavorite
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:bg-slate-800'
                }`}
                title="Toggle Favorite"
              >
                <Star className={`w-5 h-5 ${isFavorite ? 'fill-amber-400' : ''}`} />
              </button>
            )}

            <button
              onClick={() => setShowExternalOptions(true)}
              className="px-3.5 py-2 rounded-lg bg-emerald-600/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-600/25 transition text-xs font-medium flex items-center gap-2"
              title="Open in External Player"
            >
              <ExternalLink className="w-4 h-4" /> External Player
            </button>

            <button
              onClick={() => handleCopyStreamUrl()}
              className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
              title={copied ? 'Stream URL copied' : 'Copy Stream URL'}
            >
              {copied ? <Check className="w-5 h-5 text-emerald-400" /> : <Copy className="w-5 h-5" />}
            </button>

            <button
              onClick={() => setShowStats(!showStats)}
              className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:bg-slate-800 transition"
              title="Stream Info"
            >
              <Info className="w-5 h-5" />
            </button>

            <button
              onClick={onClose}
              className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:bg-rose-600/80 hover:text-white transition"
              title="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {showExternalOptions && (
          <div className="absolute inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121422] shadow-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-bold text-white">External Player Options</h3>
                  <p className="text-xs text-slate-400 mt-1">Try different launch and link formats.</p>
                </div>
                <button
                  onClick={() => setShowExternalOptions(false)}
                  className="p-2 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-3">
                <button
                  onClick={() => handleOpenExternal(directStreamUrl)}
                  className="w-full px-4 py-3 rounded-xl bg-emerald-600/15 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-600/25 transition text-sm font-medium flex items-center justify-between"
                >
                  <span>Open Direct In VLC</span>
                  <ExternalLink className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleOpenExternal(proxiedStreamUrl)}
                  className="w-full px-4 py-3 rounded-xl bg-blue-600/15 border border-blue-500/35 text-blue-300 hover:bg-blue-600/25 transition text-sm font-medium flex items-center justify-between"
                >
                  <span>Open Proxied In VLC</span>
                  <ExternalLink className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleOpenBrowserUrl(directStreamUrl)}
                  className="w-full px-4 py-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 hover:bg-amber-500/25 transition text-sm font-medium flex items-center justify-between"
                >
                  <span>Open Direct URL</span>
                  <ExternalLink className="w-4 h-4" />
                </button>

                <button
                  onClick={() => handleOpenBrowserUrl(proxiedStreamUrl)}
                  className="w-full px-4 py-3 rounded-xl bg-slate-700/60 border border-slate-600 text-slate-200 hover:bg-slate-700 transition text-sm font-medium flex items-center justify-between"
                >
                  <span>Open Proxy URL</span>
                  <ExternalLink className="w-4 h-4" />
                </button>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => handleCopyStreamUrl(directStreamUrl)}
                    className="px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700/80 text-slate-200 hover:bg-slate-800 transition text-sm font-medium"
                  >
                    Copy Direct URL
                  </button>
                  <button
                    onClick={() => handleCopyStreamUrl(proxiedStreamUrl)}
                    className="px-4 py-3 rounded-xl bg-slate-900/80 border border-slate-700/80 text-slate-200 hover:bg-slate-800 transition text-sm font-medium"
                  >
                    Copy Proxy URL
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Channel Drawer Sidebar (for live TV channel switching inside player) */}
        {showChannelDrawer && isLive && (
          <div className="absolute top-20 right-6 bottom-24 w-80 bg-slate-900/95 border border-slate-800 backdrop-blur-xl rounded-2xl shadow-2xl p-4 flex flex-col z-30 overflow-hidden">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <Tv className="w-4 h-4 text-blue-400" /> Quick Channel Guide
              </h3>
              <button onClick={() => setShowChannelDrawer(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 mt-3 pr-1 scrollbar-thin scrollbar-thumb-slate-700">
              {channelList.map((ch) => {
                const isActive = ch.id === item.id;
                return (
                  <button
                    key={ch.id}
                    onClick={() => {
                      if (onSelectChannelFromList) onSelectChannelFromList(ch);
                      setShowChannelDrawer(false);
                    }}
                    className={`w-full p-2.5 rounded-xl border text-left flex items-center gap-3 transition ${
                      isActive
                        ? 'bg-blue-600/30 border-blue-500 text-white'
                        : 'bg-slate-800/40 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {ch.num && (
                      <span className="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-blue-400">
                        {ch.num}
                      </span>
                    )}
                    <img src={ch.logo} alt="" className="w-8 h-8 object-contain rounded bg-black/40 p-0.5" />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold truncate">{ch.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {ch.currentProgram?.title || ch.categoryName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Bottom Control Bar */}
        <div
          className={`absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-black/95 via-black/70 to-transparent transition-opacity duration-300 z-20 ${
            showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {/* Progress Seekbar for VOD & Series */}
          {!isLive && (
            <div className="mb-4 flex items-center gap-3">
              <span className="text-xs font-mono text-slate-300">{formatTime(currentTime)}</span>
              <input
                type="range"
                min="0"
                max={duration || 100}
                value={currentTime}
                onChange={handleSeek}
                className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500 hover:h-2 transition-all"
              />
              <span className="text-xs font-mono text-slate-300">{formatTime(duration)}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            {/* Left Controls */}
            <div className="flex items-center gap-4">
              {isLive && onPrevChannel && (
                <button
                  onClick={onPrevChannel}
                  className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 hover:bg-blue-600 text-white transition"
                  title="Previous Channel (Down Arrow)"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <button
                onClick={handleTogglePlay}
                className="p-3.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30 transition transform active:scale-95"
                title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              >
                {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 fill-white ml-0.5" />}
              </button>

              {isLive && onNextChannel && (
                <button
                  onClick={onNextChannel}
                  className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-700/80 hover:bg-blue-600 text-white transition"
                  title="Next Channel (Up Arrow)"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}

              {!isLive && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSkip(-10)}
                    className="p-2 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
                    title="Rewind 10s"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleSkip(10)}
                    className="p-2 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
                    title="Forward 10s"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Volume Slider */}
              <div className="flex items-center gap-2 group">
                <button
                  onClick={handleToggleMute}
                  className="p-2 text-slate-300 hover:text-white transition"
                  title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                >
                  {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-20 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                />
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-3">
              {/* Aspect Ratio Selector */}
              <button
                onClick={cycleAspectRatio}
                className="px-3 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-xs font-mono font-medium text-slate-200 hover:border-blue-500 transition"
                title="Aspect Ratio"
              >
                {aspectRatio.toUpperCase()}
              </button>

              {/* Quality Settings */}
              {qualityLevels.length > 0 && (
                <div className="relative">
                  <button
                    onClick={() => setShowSettingsMenu(!showSettingsMenu)}
                    className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
                    title="Quality / Stream Settings"
                  >
                    <Settings className="w-5 h-5" />
                  </button>

                  {showSettingsMenu && (
                    <div className="absolute bottom-12 right-0 w-48 bg-slate-900 border border-slate-800 rounded-xl p-2 shadow-2xl space-y-1 z-40">
                      <div className="text-[10px] font-bold text-slate-400 px-2 py-1 uppercase border-b border-slate-800">
                        Stream Quality
                      </div>
                      <button
                        onClick={() => {
                          if (hlsRef.current) hlsRef.current.currentLevel = -1;
                          setCurrentQuality(-1);
                          setShowSettingsMenu(false);
                        }}
                        className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium ${
                          currentQuality === -1 ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        Auto (Recommended)
                      </button>
                      {qualityLevels.map((lvl) => (
                        <button
                          key={lvl.id}
                          onClick={() => {
                            if (hlsRef.current) hlsRef.current.currentLevel = lvl.id;
                            setCurrentQuality(lvl.id);
                            setShowSettingsMenu(false);
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium ${
                            currentQuality === lvl.id ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {lvl.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Picture-in-Picture */}
              <button
                onClick={handleTogglePip}
                className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
                title="Picture-in-Picture"
              >
                <PictureInPicture2 className="w-5 h-5" />
              </button>

              {/* Fullscreen */}
              <button
                onClick={handleToggleFullscreen}
                className="p-2.5 rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-300 hover:text-white transition"
                title="Fullscreen (F)"
              >
                {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
