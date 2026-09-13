import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ChevronLeft,
  ChevronRight,
  MessageSquareText,
  Pause,
  Play,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Channel, Episode, Movie, SubtitleTrack } from '../types';
import { buildApiUrl, hasExpressApi, isLocalDevApi } from '../lib/api';
import { applyTvFocus } from '../utils/focusNavigation';
import {
  buildPlaybackCandidates,
  isBlockedMixedContentUrl,
  isHlsProxyUrl,
} from '../lib/streamUrl';

export const PLAYER_REMOTE_EVENT = 'ibo-player-remote';

export type PlayerRemoteAction =
  | 'REVEAL'
  | 'CLOSE'
  | 'TOGGLE_PLAY'
  | 'SEEK_FORWARD'
  | 'SEEK_BACK'
  | 'VOLUME_UP'
  | 'VOLUME_DOWN'
  | 'MUTE'
  | 'SET_SUBTITLE';

export interface PlayerSubtitleState {
  enabled: boolean;
  inspecting: boolean;
  selectedId: string;
  tracks: Array<{ id: string; label: string }>;
}

interface NativeSubtitleOption {
  id: string;
  label: string;
  language?: string;
  textTrackIndex: number;
  source: 'native';
}

interface ExternalSubtitleOption extends SubtitleTrack {
  source: 'external' | 'extracted';
}

type SubtitleOption = NativeSubtitleOption | ExternalSubtitleOption;

interface DirectFullscreenPlayerProps {
  item: Channel | Movie | Episode;
  title: string;
  subtitle?: string;
  logoOrPoster?: string;
  isLive?: boolean;
  playbackKind?: 'live' | 'movie' | 'episode';
  onClose: () => void;
  onNextChannel?: () => void;
  onPrevChannel?: () => void;
  onSubtitleState?: (state: PlayerSubtitleState) => void;
  useServerProxy?: boolean;
}

const CHROME_IDLE_MS = 10000;
const INITIAL_LOAD_MS = 25000;

const formatClock = (secs: number) => {
  if (!Number.isFinite(secs) || secs < 0) return '0:00';
  const total = Math.floor(secs);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
};

const isVideoHealthy = (video: HTMLVideoElement | null) =>
  !!video && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !video.ended;

export const DirectFullscreenPlayer: React.FC<DirectFullscreenPlayerProps> = ({
  item,
  title,
  subtitle,
  logoOrPoster,
  isLive = false,
  playbackKind = isLive ? 'live' : 'movie',
  onClose,
  onNextChannel,
  onPrevChannel,
  onSubtitleState,
  useServerProxy = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const subtitleTrackRef = useRef<HTMLTrackElement | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const inspectedUrlRef = useRef('');
  const mediaErrorRecoveriesRef = useRef(0);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedSubtitleId, setSelectedSubtitleId] = useState('off');
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const [nativeSubtitleTracks, setNativeSubtitleTracks] = useState<NativeSubtitleOption[]>([]);
  const [extractedSubtitleTracks, setExtractedSubtitleTracks] = useState<ExternalSubtitleOption[]>([]);
  const [isInspectingSubtitles, setIsInspectingSubtitles] = useState(false);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const listTextTracks = (video: HTMLVideoElement): TextTrack[] =>
    Array.from({ length: video.textTracks.length }, (_, index) => video.textTracks[index]);

  const rankSubtitle = (language?: string, label?: string) => {
    const normalized = `${language || ''} ${label || ''}`.toLowerCase();
    if (normalized.includes('eng') || normalized.includes('en')) return 0;
    if (
      normalized.includes('srp') ||
      normalized.includes('serb') ||
      normalized.includes('sr ') ||
      normalized.includes('sr-') ||
      normalized.includes('serbian')
    ) {
      return 1;
    }
    return 2;
  };

  const subtitleTracks = useMemo<ExternalSubtitleOption[]>(() => {
    const tracks = 'subtitles' in item && Array.isArray(item.subtitles) ? item.subtitles : [];
    return tracks
      .filter((track) => track.url && track.format)
      .map((track) => ({
        ...track,
        id: `external:${track.id}`,
        source: 'external' as const,
      }))
      .sort((a, b) => {
        const rankDelta = rankSubtitle(a.language, a.label) - rankSubtitle(b.language, b.label);
        return rankDelta !== 0 ? rankDelta : a.label.localeCompare(b.label);
      });
  }, [item]);

  const subtitleOptions = useMemo<SubtitleOption[]>(() => {
    return [...nativeSubtitleTracks, ...subtitleTracks, ...extractedSubtitleTracks].sort((a, b) => {
      const rankDelta = rankSubtitle(a.language, a.label) - rankSubtitle(b.language, b.label);
      return rankDelta !== 0 ? rankDelta : a.label.localeCompare(b.label);
    });
  }, [nativeSubtitleTracks, subtitleTracks, extractedSubtitleTracks]);

  const selectedSubtitle = subtitleOptions.find((track) => track.id === selectedSubtitleId) || null;
  const showSubtitleControls = !isLive && playbackKind !== 'live';
  const showChannelSwitch = playbackKind !== 'movie' && !!(onPrevChannel || onNextChannel);
  const showSeekBar = !isLive && playbackKind !== 'live' && Number.isFinite(duration) && duration > 0;
  const keepChromeVisible = showSubtitleMenu;

  const getSubtitleProxyUrl = (track: SubtitleTrack) =>
    buildApiUrl(`/api/proxy/subtitle?url=${encodeURIComponent(track.url)}`);

  const getSubtitleTrackSrc = (track: ExternalSubtitleOption) =>
    track.source === 'extracted' ? buildApiUrl(track.url) : getSubtitleProxyUrl(track);

  const allowLocalStreamProxy = isLocalDevApi() && useServerProxy;

  const hlsProxyPlaybackUrl = useMemo(() => {
    const url = item.streamUrl;
    if (!url || !/^https?:\/\//i.test(url)) return '';
    const looksHls = /\.m3u8(\?|$)/i.test(url) || isLive;
    if (!looksHls) return '';
    return buildApiUrl(`/api/proxy/hls?url=${encodeURIComponent(url)}`);
  }, [item.streamUrl, isLive]);

  const proxiedPlaybackUrl = useMemo(() => {
    if (!allowLocalStreamProxy) return '';
    const url = item.streamUrl;
    if (!url || !/^https?:\/\//i.test(url)) return '';
    return buildApiUrl(`/api/proxy/stream?url=${encodeURIComponent(url)}`);
  }, [allowLocalStreamProxy, item.streamUrl]);

  const playbackCandidates = useMemo(
    () => buildPlaybackCandidates(item.streamUrl, proxiedPlaybackUrl, hlsProxyPlaybackUrl),
    [proxiedPlaybackUrl, hlsProxyPlaybackUrl, item.streamUrl]
  );

  const safePlay = (video: HTMLVideoElement) => {
    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch((err: any) => {
        if (err?.name === 'AbortError' || err?.name === 'NotAllowedError') return;
        console.warn('Playback start error:', err);
      });
    }
  };

  const reportFatalIfIdle = useCallback((message: string) => {
    const video = videoRef.current;
    if (isVideoHealthy(video) && (video?.currentTime || 0) > 0.25) {
      setIsLoading(false);
      setErrorMessage('');
      return;
    }
    setIsLoading(false);
    setErrorMessage(message);
  }, []);

  const clearIdleTimer = () => {
    if (idleTimerRef.current) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const scheduleChromeHide = useCallback(() => {
    clearIdleTimer();
    if (showSubtitleMenu) return;
    idleTimerRef.current = window.setTimeout(() => {
      setShowSubtitleMenu(false);
      setChromeVisible(false);
    }, CHROME_IDLE_MS);
  }, [showSubtitleMenu]);

  const revealChrome = useCallback(() => {
    setChromeVisible(true);
    scheduleChromeHide();
  }, [scheduleChromeHide]);

  const changeVolumeBy = (delta: number) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.max(0, Math.min(1, (video.muted ? 0 : video.volume) + delta));
    video.volume = next;
    video.muted = next === 0;
    setVolume(next);
    setIsMuted(next === 0);
  };

  useEffect(() => {
    const closeButton = containerRef.current?.querySelector<HTMLElement>('[data-tv-player-close="true"]');
    if (closeButton) {
      window.setTimeout(() => applyTvFocus(closeButton), 40);
    }

    const onRemote = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: PlayerRemoteAction; subtitleId?: string }>).detail;
      const action = detail?.action;
      if (!action) return;
      revealChrome();
      const video = videoRef.current;

      if (action === 'REVEAL') {
        const closeBtn = containerRef.current?.querySelector<HTMLElement>('[data-tv-player-close="true"]');
        const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (closeBtn && (!active || !containerRef.current?.contains(active))) {
          applyTvFocus(closeBtn);
        }
        return;
      }
      if (action === 'CLOSE') {
        onClose();
        return;
      }
      if (action === 'TOGGLE_PLAY') {
        if (!video) return;
        if (video.paused) safePlay(video);
        else video.pause();
        return;
      }
      if (action === 'SEEK_FORWARD') {
        seekTo((video?.currentTime || 0) + 10);
        return;
      }
      if (action === 'SEEK_BACK') {
        seekTo((video?.currentTime || 0) - 10);
        return;
      }
      if (action === 'VOLUME_UP') {
        changeVolumeBy(0.1);
        return;
      }
      if (action === 'VOLUME_DOWN') {
        changeVolumeBy(-0.1);
        return;
      }
      if (action === 'MUTE') {
        if (!video) return;
        video.muted = !video.muted;
        setIsMuted(video.muted);
        return;
      }
      if (action === 'SET_SUBTITLE') {
        setSelectedSubtitleId(detail?.subtitleId || 'off');
        setShowSubtitleMenu(false);
      }
    };

    window.addEventListener(PLAYER_REMOTE_EVENT, onRemote as EventListener);
    return () => window.removeEventListener(PLAYER_REMOTE_EVENT, onRemote as EventListener);
  }, [onClose, revealChrome]);

  const seekTo = (nextTime: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(nextTime)) return;
    const max = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : nextTime;
    const clamped = Math.max(0, Math.min(nextTime, max));
    try {
      video.currentTime = clamped;
    } catch (err) {
      console.warn('Seek failed:', err);
      return;
    }
    setCurrentTime(clamped);
    const hls = hlsRef.current;
    if (hls && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
      hls.startLoad(clamped);
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || playbackCandidates.length === 0) return;

    const lowerUrl = `${item.streamUrl} ${proxiedPlaybackUrl} ${hlsProxyPlaybackUrl}`.toLowerCase();
    const isHlsStream =
      lowerUrl.includes('.m3u8') ||
      (item as Channel).streamType === 'hls' ||
      Boolean(hlsProxyPlaybackUrl);

    let disposed = false;
    let playbackStarted = false;
    mediaErrorRecoveriesRef.current = 0;

    setIsLoading(true);
    setErrorMessage('');
    setNativeSubtitleTracks([]);
    setExtractedSubtitleTracks([]);
    inspectedUrlRef.current = '';
    video.pause();
    video.removeAttribute('src');
    video.load();

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const refreshNativeTextTracks = () => {
      if (disposed) return;
      const tracks = listTextTracks(video)
        .map((track, index) => ({
          id: `native:${index}`,
          label: track.label || track.language || `Embedded ${index + 1}`,
          language: track.language || undefined,
          textTrackIndex: index,
          source: 'native' as const,
        }))
        .filter((track) => track.label);
      setNativeSubtitleTracks(tracks);
    };

    const markReady = () => {
      if (disposed) return;
      playbackStarted = true;
      setIsLoading(false);
      setErrorMessage('');
      refreshNativeTextTracks();
    };

    const onPlaying = () => {
      playbackStarted = true;
      markReady();
      setIsPlaying(true);
    };
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => {
      if (!disposed && !playbackStarted) setIsLoading(true);
    };
    const onTimeUpdate = () => {
      if (disposed) return;
      setCurrentTime(video.currentTime || 0);
      if (Number.isFinite(video.duration)) setDuration(video.duration);
      if (playbackStarted) setErrorMessage('');
    };
    const onLoadedMetadata = () => {
      if (disposed) return;
      if (Number.isFinite(video.duration)) setDuration(video.duration);
    };

    video.addEventListener('loadeddata', markReady);
    video.addEventListener('canplay', markReady);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', onLoadedMetadata);
    const onSeeking = () => {
      const hls = hlsRef.current;
      if (!hls || disposed) return;
      if (video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
        hls.startLoad(video.currentTime);
      }
    };
    video.addEventListener('seeking', onSeeking);
    video.textTracks.addEventListener?.('addtrack', refreshNativeTextTracks as EventListener);
    video.textTracks.addEventListener?.('removetrack', refreshNativeTextTracks as EventListener);

    const loadFailed = () => {
      if (disposed) return;
      const usedHlsProxy = playbackCandidates.some((url) => url.includes('/api/proxy/hls'));
      const blockedHttp = playbackCandidates.some(isBlockedMixedContentUrl);
      let message = 'This stream could not be loaded.';
      if (usedHlsProxy) {
        message =
          'Live video did not start. The catalog loaded, but the IPTV server often blocks cloud IPs (HTTP 511) or the stream has no CORS. Try another channel, or play the direct URL in VLC.';
      } else if (blockedHttp && !allowLocalStreamProxy) {
        message =
          'This HTTP stream cannot play on an HTTPS site (mixed content / CORS). It works on localhost because the local server can proxy it.';
      }
      reportFatalIfIdle(message);
    };

    const initialLoadTimer = window.setTimeout(() => {
      if (disposed || playbackStarted || isVideoHealthy(video)) return;
      loadFailed();
    }, INITIAL_LOAD_MS);

    const startPlaybackAttempt = (candidateIndex: number) => {
      if (disposed) return;
      const sourceUrl = playbackCandidates[candidateIndex];
      if (!sourceUrl) {
        loadFailed();
        return;
      }

      let hlsRetryCount = 0;
      let nativeTriedForSource = false;
      const nativeErrorHandler = () => {
        video.removeEventListener('error', nativeErrorHandler);
        if (disposed) return;
        if (playbackStarted && isVideoHealthy(video)) return;
        if (hlsRef.current) {
          hlsRef.current.recoverMediaError();
          safePlay(video);
          return;
        }
        tryNextSource();
      };

      const tryNextSource = () => {
        if (disposed) return;
        if (playbackStarted && isVideoHealthy(video)) return;
        video.removeEventListener('error', nativeErrorHandler);
        if (candidateIndex + 1 < playbackCandidates.length) {
          startPlaybackAttempt(candidateIndex + 1);
          return;
        }
        loadFailed();
      };

      const initNativePlayer = () => {
        nativeTriedForSource = true;
        video.addEventListener('error', nativeErrorHandler);
        video.src = sourceUrl;
        safePlay(video);
      };

      const initHlsPlayer = () => {
        const failFast =
          isBlockedMixedContentUrl(sourceUrl) || isHlsProxyUrl(sourceUrl);
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
          backBufferLength: 90,
          maxBufferLength: isLive ? 30 : 60,
          maxMaxBufferLength: isLive ? 120 : 180,
          manifestLoadingTimeOut: failFast ? 8000 : 20000,
          levelLoadingTimeOut: failFast ? 8000 : 20000,
          fragLoadingTimeOut: failFast ? 8000 : 30000,
          manifestLoadingMaxRetry: failFast ? 1 : 4,
          levelLoadingMaxRetry: failFast ? 1 : 4,
          fragLoadingMaxRetry: failFast ? 1 : 6,
        });

        hlsRef.current = hls;
        hls.loadSource(sourceUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (disposed) return;
          refreshNativeTextTracks();
          playbackStarted = true;
          safePlay(video);
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (disposed || hlsRef.current !== hls) return;
          if (!data.fatal) return;

          if (data.type === Hls.ErrorTypes.NETWORK_ERROR && hlsRetryCount < 8) {
            if (isBlockedMixedContentUrl(sourceUrl) || isHlsProxyUrl(sourceUrl)) {
              tryNextSource();
              return;
            }
            hlsRetryCount += 1;
            hls.startLoad();
            return;
          }

          if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaErrorRecoveriesRef.current < 8) {
            mediaErrorRecoveriesRef.current += 1;
            hls.recoverMediaError();
            return;
          }

          if (isVideoHealthy(video) && playbackStarted) {
            hls.startLoad();
            return;
          }

          hls.destroy();
          if (hlsRef.current === hls) hlsRef.current = null;

          if (!nativeTriedForSource && video.canPlayType('application/vnd.apple.mpegurl')) {
            initNativePlayer();
            return;
          }

          tryNextSource();
        });
      };

      if (isHlsStream && Hls.isSupported()) {
        initHlsPlayer();
        return;
      }
      if (isHlsStream && video.canPlayType('application/vnd.apple.mpegurl')) {
        initNativePlayer();
        return;
      }
      initNativePlayer();
    };

    startPlaybackAttempt(0);

    return () => {
      disposed = true;
      window.clearTimeout(initialLoadTimer);
      video.removeEventListener('loadeddata', markReady);
      video.removeEventListener('canplay', markReady);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('loadedmetadata', onLoadedMetadata);
      video.removeEventListener('seeking', onSeeking);
      video.textTracks.removeEventListener?.('addtrack', refreshNativeTextTracks as EventListener);
      video.textTracks.removeEventListener?.('removetrack', refreshNativeTextTracks as EventListener);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [item.streamUrl, proxiedPlaybackUrl, hlsProxyPlaybackUrl, playbackCandidates, isLive, reportFatalIfIdle, allowLocalStreamProxy]);

  useEffect(() => {
    if (isLive || playbackKind === 'live') {
      setExtractedSubtitleTracks([]);
      return;
    }
    if (!hasExpressApi()) {
      setExtractedSubtitleTracks([]);
      return;
    }
    if (subtitleTracks.length > 0) return;
    if (inspectedUrlRef.current === item.streamUrl) return;
    if (item.streamUrl.toLowerCase().includes('.m3u8')) return;

    const controller = new AbortController();
    inspectedUrlRef.current = item.streamUrl;
    setIsInspectingSubtitles(true);

    fetch(buildApiUrl(`/api/subtitles/inspect?url=${encodeURIComponent(item.streamUrl)}`), {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Subtitle inspect HTTP ${res.status}`);
        return res.json();
      })
      .then((payload) => {
        const tracks = Array.isArray(payload?.tracks)
          ? payload.tracks
              .filter((track: any) => track?.url && track?.id)
              .map(
                (track: any): ExternalSubtitleOption => ({
                  id: `extracted:${track.id}`,
                  label: track.label || track.language || 'Embedded subtitle',
                  language: track.language,
                  format: 'vtt',
                  url: track.url,
                  source: 'extracted',
                })
              )
          : [];
        setExtractedSubtitleTracks(tracks);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.warn('Subtitle inspect fallback failed:', err);
          inspectedUrlRef.current = '';
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsInspectingSubtitles(false);
      });

    return () => controller.abort();
  }, [item.streamUrl, isLive, playbackKind, subtitleTracks.length]);

  useEffect(() => {
    onSubtitleState?.({
      enabled: showSubtitleControls,
      inspecting: isInspectingSubtitles,
      selectedId: selectedSubtitleId,
      tracks: subtitleOptions.map((track) => ({ id: track.id, label: track.label })),
    });
  }, [isInspectingSubtitles, onSubtitleState, selectedSubtitleId, showSubtitleControls, subtitleOptions]);

  useEffect(() => {
    return () => {
      onSubtitleState?.({
        enabled: false,
        inspecting: false,
        selectedId: 'off',
        tracks: [],
      });
    };
  }, [onSubtitleState]);

  useEffect(() => {
    setShowSubtitleMenu(false);
    if (subtitleOptions.some((track) => track.id === selectedSubtitleId)) return;
    setSelectedSubtitleId('off');
  }, [subtitleOptions, selectedSubtitleId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (subtitleTrackRef.current) {
      subtitleTrackRef.current.remove();
      subtitleTrackRef.current = null;
    }

    listTextTracks(video).forEach((track) => {
      track.mode = 'disabled';
    });

    if (!selectedSubtitle) return;

    if (selectedSubtitle.source === 'native') {
      const nativeTrack = video.textTracks[selectedSubtitle.textTrackIndex];
      if (nativeTrack) nativeTrack.mode = 'showing';
      return;
    }

    const trackEl = document.createElement('track');
    trackEl.kind = 'subtitles';
    trackEl.label = selectedSubtitle.label;
    trackEl.srclang = (selectedSubtitle.language || selectedSubtitle.label || 'en').slice(0, 2).toLowerCase();
    trackEl.src = getSubtitleTrackSrc(selectedSubtitle);
    trackEl.default = true;
    trackEl.addEventListener('load', () => {
      listTextTracks(video).forEach((track) => {
        track.mode = track.label === selectedSubtitle.label ? 'showing' : 'disabled';
      });
    });

    subtitleTrackRef.current = trackEl;
    video.appendChild(trackEl);

    return () => {
      trackEl.remove();
      if (subtitleTrackRef.current === trackEl) subtitleTrackRef.current = null;
    };
  }, [selectedSubtitle]);

  useEffect(() => {
    if (keepChromeVisible) {
      clearIdleTimer();
      setChromeVisible(true);
      return;
    }
    scheduleChromeHide();
    return () => clearIdleTimer();
  }, [keepChromeVisible, scheduleChromeHide]);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const onActivity = () => revealChrome();
    node.addEventListener('mousemove', onActivity);
    node.addEventListener('pointerdown', onActivity);
    node.addEventListener('touchstart', onActivity, { passive: true });
    window.addEventListener('keydown', onActivity);
    return () => {
      node.removeEventListener('mousemove', onActivity);
      node.removeEventListener('pointerdown', onActivity);
      node.removeEventListener('touchstart', onActivity);
      window.removeEventListener('keydown', onActivity);
    };
  }, [revealChrome]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key === ' ' || event.key === 'k') {
        event.preventDefault();
        const video = videoRef.current;
        if (!video) return;
        if (video.paused) safePlay(video);
        else video.pause();
        return;
      }
      if (event.key === 'm') {
        const video = videoRef.current;
        if (!video) return;
        video.muted = !video.muted;
        setIsMuted(video.muted);
        return;
      }
      if (showSeekBar && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        const active = document.activeElement;
        if (active instanceof HTMLInputElement && active.type === 'range' && active.getAttribute('aria-label') === 'Seek') {
          event.preventDefault();
          seekTo((videoRef.current?.currentTime || 0) + (event.key === 'ArrowRight' ? 10 : -10));
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, showSeekBar]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) safePlay(video);
    else video.pause();
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const onVolumeInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(event.target.value);
    const video = videoRef.current;
    setVolume(next);
    if (!video) return;
    video.volume = next;
    video.muted = next === 0;
    setIsMuted(next === 0);
  };

  const chromeClass = chromeVisible ? 'opacity-100' : 'pointer-events-none opacity-0';

  return (
    <div
      ref={containerRef}
      data-player-root="true"
      data-player-chrome={chromeVisible ? 'visible' : 'hidden'}
      className={`fixed inset-0 z-[80] bg-black ${chromeVisible ? 'cursor-auto' : 'cursor-none'}`}
    >
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full bg-black object-contain"
        autoPlay
        playsInline
        crossOrigin="anonymous"
        poster={logoOrPoster}
        onClick={togglePlay}
      />

      <button
        type="button"
        data-tv-zone="player-controls"
        data-tv-player-close="true"
        data-tv-always-focus="true"
        data-tv-autofocus="true"
        onClick={onClose}
        className={`absolute right-6 top-6 z-[90] rounded-2xl border border-white/30 bg-black/70 p-3 text-white shadow-2xl transition-opacity duration-300 hover:bg-rose-600 focus:outline-none focus:ring-4 focus:ring-rose-400 ${chromeClass}`}
        title="Close stream"
      >
        <X className="h-6 w-6" />
      </button>

      <div
        className={`pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent p-6 pr-24 transition-opacity duration-300 ${chromeClass}`}
      >
        <div className="min-w-0 pr-4">
          <div className="truncate text-3xl font-black text-white">{title}</div>
          {subtitle && <div className="mt-1 truncate text-sm text-gray-300">{subtitle}</div>}
        </div>
      </div>

      {showSubtitleControls && (
        <div
          className={`absolute right-6 top-24 z-10 transition-opacity duration-300 ${
            chromeVisible || showSubtitleMenu ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <button
            onClick={() => setShowSubtitleMenu((open) => !open)}
            data-tv-zone="player-controls"
            className="rounded-2xl border border-white/20 bg-black/50 px-4 py-3 text-white transition hover:bg-black/70 focus:outline-none focus:ring-4 focus:ring-blue-400"
            title="Subtitle options"
          >
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4" />
              <span className="text-sm font-semibold">
                {selectedSubtitle
                  ? selectedSubtitle.label
                  : subtitleOptions.length > 0
                    ? 'Subtitles Off'
                    : 'No Subtitles'}
              </span>
            </div>
          </button>

          {showSubtitleMenu && (
            <div className="mt-2 w-64 rounded-2xl border border-white/15 bg-black/85 p-2 shadow-2xl backdrop-blur">
              <button
                onClick={() => {
                  setSelectedSubtitleId('off');
                  setShowSubtitleMenu(false);
                }}
                className={`w-full rounded-xl px-3 py-2 text-left text-sm transition ${
                  selectedSubtitleId === 'off'
                    ? 'bg-blue-600/30 text-white'
                    : 'text-gray-200 hover:bg-white/10'
                }`}
              >
                Off
              </button>
              {subtitleOptions.length === 0 ? (
                <div className="mt-1 rounded-xl px-3 py-2 text-left text-sm text-gray-400">
                  {isInspectingSubtitles
                    ? 'Checking embedded subtitles...'
                    : 'No subtitles available for this video.'}
                </div>
              ) : (
                subtitleOptions.map((track) => (
                  <button
                    key={track.id}
                    onClick={() => {
                      setSelectedSubtitleId(track.id);
                      setShowSubtitleMenu(false);
                    }}
                    className={`mt-1 w-full rounded-xl px-3 py-2 text-left text-sm transition ${
                      selectedSubtitleId === track.id
                        ? 'bg-blue-600/30 text-white'
                        : 'text-gray-200 hover:bg-white/10'
                    }`}
                  >
                    {track.label}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {isLoading && !errorMessage && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-3xl border border-white/10 bg-black/70 px-6 py-4 text-lg font-bold text-white">
            Loading stream...
          </div>
        </div>
      )}

      {errorMessage && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="max-w-lg rounded-3xl border border-rose-500/30 bg-black/80 px-6 py-5 text-center text-white">
            <div className="text-lg font-bold">Playback failed</div>
            <div className="mt-2 text-sm text-gray-300">{errorMessage}</div>
            <div className="mt-2 text-xs text-gray-400">Close the player to return to the app.</div>
          </div>
        </div>
      )}

      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-6 pb-6 pt-10 transition-opacity duration-300 ${chromeClass}`}
      >
        {showSeekBar && (
          <div className="mb-4 flex items-center gap-3">
            <span className="w-16 text-right font-mono text-xs text-slate-200">{formatClock(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration}
              step={0.25}
              value={Math.min(currentTime, duration)}
              onChange={(event) => seekTo(Number(event.target.value))}
              data-tv-zone="player-controls"
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-white/25 accent-blue-500"
              aria-label="Seek"
            />
            <span className="w-16 font-mono text-xs text-slate-200">{formatClock(duration)}</span>
          </div>
        )}

        <div className="relative flex items-center justify-center gap-4">
          {showChannelSwitch && (
            <button
              onClick={onPrevChannel}
              data-tv-zone="player-controls"
              className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70 focus:outline-none focus:ring-4 focus:ring-blue-400"
              title={playbackKind === 'episode' ? 'Previous episode' : 'Previous channel'}
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          <button
            onClick={togglePlay}
            data-tv-zone="player-controls"
            className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70 focus:outline-none focus:ring-4 focus:ring-blue-400"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>

          {(playbackKind === 'movie' || showChannelSwitch) && (
            <button
              onClick={onClose}
              data-tv-zone="player-controls"
              className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70 focus:outline-none focus:ring-4 focus:ring-rose-400"
              title="Close stream"
            >
              <X className="h-5 w-5" />
            </button>
          )}

          {showChannelSwitch && (
            <button
              onClick={onNextChannel}
              data-tv-zone="player-controls"
              className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70 focus:outline-none focus:ring-4 focus:ring-blue-400"
              title={playbackKind === 'episode' ? 'Next episode' : 'Next channel'}
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          )}

          <div className="absolute right-0 flex items-center gap-2">
            <button
              onClick={toggleMute}
              data-tv-zone="player-controls"
              className="rounded-2xl border border-white/20 bg-black/50 p-3 text-white transition hover:bg-black/70 focus:outline-none focus:ring-4 focus:ring-blue-400"
              title={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={onVolumeInput}
              className="h-1.5 w-24 cursor-pointer appearance-none rounded-lg bg-white/25 accent-blue-500"
              aria-label="Volume"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
