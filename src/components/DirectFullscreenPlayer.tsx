import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ChevronLeft, ChevronRight, MessageSquareText, X } from 'lucide-react';
import { Channel, Episode, Movie, SubtitleTrack } from '../types';
import { buildApiUrl } from '../lib/api';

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
}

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
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const subtitleTrackRef = useRef<HTMLTrackElement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string>('off');
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const [nativeSubtitleTracks, setNativeSubtitleTracks] = useState<NativeSubtitleOption[]>([]);
  const [extractedSubtitleTracks, setExtractedSubtitleTracks] = useState<ExternalSubtitleOption[]>([]);
  const [isInspectingSubtitles, setIsInspectingSubtitles] = useState(false);

  const listTextTracks = (video: HTMLVideoElement): TextTrack[] =>
    Array.from({ length: video.textTracks.length }, (_, index) => video.textTracks[index]);

  const rankSubtitle = (language?: string, label?: string) => {
    const normalized = `${language || ''} ${label || ''}`.toLowerCase();
    if (normalized.includes('eng')) return 0;
    if (normalized.includes('en')) return 0;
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

  const subtitleTracks = React.useMemo<ExternalSubtitleOption[]>(() => {
    const tracks = 'subtitles' in item && Array.isArray(item.subtitles) ? item.subtitles : [];
    return tracks
      .filter((track) => track.url && track.format)
      .slice()
      .map((track) => ({
        ...track,
        id: `external:${track.id}`,
        source: 'external' as const,
      }))
      .sort((a, b) => {
        const rankDelta = rankSubtitle(a.language, a.label) - rankSubtitle(b.language, b.label);
        if (rankDelta !== 0) return rankDelta;
        return a.label.localeCompare(b.label);
      });
  }, [item]);

  const subtitleOptions = React.useMemo<SubtitleOption[]>(() => {
    return [...nativeSubtitleTracks, ...subtitleTracks, ...extractedSubtitleTracks].sort((a, b) => {
      const rankDelta = rankSubtitle(a.language, a.label) - rankSubtitle(b.language, b.label);
      if (rankDelta !== 0) return rankDelta;
      return a.label.localeCompare(b.label);
    });
  }, [nativeSubtitleTracks, subtitleTracks, extractedSubtitleTracks]);

  const selectedSubtitle = subtitleOptions.find((track) => track.id === selectedSubtitleId) || null;
  const showSubtitleControls = !isLive && playbackKind !== 'live';
  const showChannelSwitch = playbackKind !== 'movie' && !!(onPrevChannel || onNextChannel);

  const getSubtitleProxyUrl = (track: SubtitleTrack) =>
    buildApiUrl(`/api/proxy/subtitle?url=${encodeURIComponent(track.url)}`);

  const getSubtitleTrackSrc = (track: ExternalSubtitleOption) =>
    track.source === 'extracted' ? buildApiUrl(track.url) : getSubtitleProxyUrl(track);

  const proxiedPlaybackUrl = React.useMemo(() => {
    const url = item.streamUrl;
    if (!url) return '';

    const lowerUrl = url.toLowerCase();
    const isHttp = lowerUrl.startsWith('http://');
    const isSegmentedStream = lowerUrl.includes('.m3u8') || lowerUrl.includes('.ts');
    const isProgressiveVod =
      lowerUrl.includes('.mp4') ||
      lowerUrl.includes('.mkv') ||
      lowerUrl.includes('.avi') ||
      lowerUrl.includes('.mov');

    if (isSegmentedStream || (isLive && isHttp && !isProgressiveVod)) {
      return buildApiUrl(`/api/proxy/stream?url=${encodeURIComponent(url)}`);
    }

    return '';
  }, [item.streamUrl, isLive]);

  const playbackCandidates = React.useMemo(() => {
    const candidates = [proxiedPlaybackUrl, item.streamUrl].filter(Boolean);
    return candidates.filter((candidate, index) => candidates.indexOf(candidate) === index);
  }, [proxiedPlaybackUrl, item.streamUrl]);

  const safePlay = (video: HTMLVideoElement) => {
    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch((err: any) => {
        if (err?.name === 'AbortError' || err?.name === 'NotAllowedError') {
          return;
        }
        console.warn('Fullscreen playback error:', err);
      });
    }
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video || playbackCandidates.length === 0) return;

    const lowerPlaybackUrl = proxiedPlaybackUrl.toLowerCase();
    const isHlsStream =
      item.streamUrl.toLowerCase().includes('.m3u8') ||
      lowerPlaybackUrl.includes('.m3u8') ||
      (item as Channel).streamType === 'hls' ||
      isLive;

    setIsLoading(true);
    setErrorMessage('');
    setNativeSubtitleTracks([]);
    setExtractedSubtitleTracks([]);
    video.pause();
    video.removeAttribute('src');
    video.load();

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const refreshNativeTextTracks = () => {
      const tracks = listTextTracks(video)
        .map((track, index) => {
          const label = track.label || track.language || `Embedded ${index + 1}`;
          return {
            id: `native:${index}`,
            label,
            language: track.language || undefined,
            textTrackIndex: index,
            source: 'native' as const,
          };
        })
        .filter((track) => track.label);

      setNativeSubtitleTracks(tracks);
      if (tracks.length > 0) {
        console.debug('Native browser subtitle tracks detected', tracks);
      }
    };

    const markReady = () => {
      setIsLoading(false);
      setErrorMessage('');
      refreshNativeTextTracks();
    };
    video.addEventListener('loadeddata', markReady);
    video.addEventListener('canplay', markReady);
    video.textTracks.addEventListener?.('addtrack', refreshNativeTextTracks as EventListener);
    video.textTracks.addEventListener?.('removetrack', refreshNativeTextTracks as EventListener);

    const loadFailed = () => {
      setIsLoading(false);
      setErrorMessage(isHlsStream ? 'Fullscreen player could not start this HLS stream.' : 'Stream could not be loaded in fullscreen mode.');
    };

    const startPlaybackAttempt = (candidateIndex: number) => {
      const sourceUrl = playbackCandidates[candidateIndex];
      if (!sourceUrl) {
        loadFailed();
        return;
      }

      let hlsRetryCount = 0;
      let hlsTriedForSource = false;
      let nativeTriedForSource = false;
      let completed = false;

      const tryNextSource = () => {
        if (candidateIndex + 1 < playbackCandidates.length) {
          startPlaybackAttempt(candidateIndex + 1);
          return;
        }
        loadFailed();
      };

      const initNativePlayer = () => {
        nativeTriedForSource = true;
        const handleNativeError = () => {
          video.removeEventListener('error', handleNativeError);
          tryNextSource();
        };

        video.addEventListener('error', handleNativeError, { once: true });
        video.src = sourceUrl;
        video.load();
        safePlay(video);
      };

      const initHlsPlayer = () => {
        hlsTriedForSource = true;
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: false,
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
        hls.loadSource(sourceUrl);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_LOADED, (_event, data) => {
          console.debug('HLS manifest loaded for subtitle inspection', {
            url: data?.url,
            levels: data?.levels?.length ?? 0,
            audioTracks: data?.audioTracks?.length ?? 0,
            subtitleTracks: hls.subtitleTracks,
          });
        });
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
          console.debug('HLS subtitle tracks updated', data.subtitleTracks);
          window.setTimeout(() => {
            refreshNativeTextTracks();
            console.debug(
              'Browser textTracks after HLS subtitle update',
              Array.from<TextTrack>(video.textTracks).map((track, index) => ({
                index,
                kind: track.kind,
                label: track.label,
                language: track.language,
                mode: track.mode,
              }))
            );
          }, 0);
        });
        hls.on(Hls.Events.SUBTITLE_TRACK_SWITCH, (_event, data) => {
          console.debug('HLS subtitle track switched', data);
        });
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          refreshNativeTextTracks();
          console.debug(
            'Browser textTracks after HLS manifest parse',
            listTextTracks(video).map((track, index) => ({
              index,
              kind: track.kind,
              label: track.label,
              language: track.language,
              mode: track.mode,
            }))
          );
          completed = true;
          safePlay(video);
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (!data.fatal || completed) return;

          switch (data.type) {
            case Hls.ErrorTypes.NETWORK_ERROR:
              if (hlsRetryCount < 2) {
                hlsRetryCount += 1;
                hls.startLoad();
                return;
              }
              break;
            case Hls.ErrorTypes.MEDIA_ERROR:
              hls.recoverMediaError();
              return;
            default:
              break;
          }

          if (hlsRef.current === hls) {
            hls.destroy();
            hlsRef.current = null;
          }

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

      if (isHlsStream && !hlsTriedForSource && video.canPlayType('application/vnd.apple.mpegurl')) {
        initNativePlayer();
        return;
      }

      initNativePlayer();
    };

    startPlaybackAttempt(0);

    return () => {
      video.removeEventListener('loadeddata', markReady);
      video.removeEventListener('canplay', markReady);
      video.textTracks.removeEventListener?.('addtrack', refreshNativeTextTracks as EventListener);
      video.textTracks.removeEventListener?.('removetrack', refreshNativeTextTracks as EventListener);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [item, proxiedPlaybackUrl, playbackCandidates, isLive]);

  useEffect(() => {
    if (isLive) {
      setExtractedSubtitleTracks([]);
      return;
    }

    const controller = new AbortController();
    setIsInspectingSubtitles(true);

    fetch(buildApiUrl(`/api/subtitles/inspect?url=${encodeURIComponent(item.streamUrl)}`), {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Subtitle inspect HTTP ${res.status}`);
        }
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
        if (tracks.length > 0) {
          console.debug('Server-extracted subtitle tracks detected', tracks);
        }
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          console.warn('Subtitle inspect fallback failed:', err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsInspectingSubtitles(false);
        }
      });

    return () => controller.abort();
  }, [item.streamUrl, isLive]);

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
      if (nativeTrack) {
        nativeTrack.mode = 'showing';
      }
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
      if (subtitleTrackRef.current === trackEl) {
        subtitleTrackRef.current = null;
      }
    };
  }, [selectedSubtitle]);

  return (
    <div ref={containerRef} className="fixed inset-0 z-[80] bg-black">
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full bg-black object-contain"
        controls
        autoPlay
        playsInline
        controlsList="nofullscreen"
        crossOrigin="anonymous"
        poster={logoOrPoster}
      />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-gradient-to-b from-black/80 via-black/30 to-transparent p-6">
        <div className="min-w-0 pr-4">
          <div className="truncate text-3xl font-black text-white">{title}</div>
          {subtitle && <div className="mt-1 truncate text-sm text-gray-300">{subtitle}</div>}
        </div>
        {!showChannelSwitch && (
          <button
            onClick={onClose}
            className="pointer-events-auto rounded-2xl border border-white/20 bg-black/40 p-3 text-white transition hover:bg-black/60"
            title="Close stream"
          >
            <X className="h-6 w-6" />
          </button>
        )}
      </div>

      {showSubtitleControls && (
        <div className="absolute right-6 top-24 z-10">
          <button
            onClick={() => setShowSubtitleMenu((prev) => !prev)}
            className="rounded-2xl border border-white/20 bg-black/50 px-4 py-3 text-white transition hover:bg-black/70"
            title="Subtitle options"
          >
            <div className="flex items-center gap-2">
              <MessageSquareText className="h-4 w-4" />
              <span className="text-sm font-semibold">
                {selectedSubtitle ? selectedSubtitle.label : subtitleOptions.length > 0 ? 'Subtitles Off' : 'No Subtitles'}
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
                  {isInspectingSubtitles ? 'Checking embedded subtitles...' : 'No subtitles available for this video.'}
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

      {playbackKind === 'movie' && (
        <div className="absolute inset-x-0 bottom-6 flex items-center justify-center">
          <button
            onClick={onClose}
            className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70"
            title="Close stream"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {showChannelSwitch && (
        <div className="absolute inset-x-0 bottom-6 flex items-center justify-center gap-4">
          <button
            onClick={onPrevChannel}
            className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70"
            title={playbackKind === 'episode' ? 'Previous episode' : 'Previous channel'}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={onClose}
            className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70"
            title="Close stream"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            onClick={onNextChannel}
            className="rounded-2xl border border-white/20 bg-black/50 px-5 py-3 text-white transition hover:bg-black/70"
            title={playbackKind === 'episode' ? 'Next episode' : 'Next channel'}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
};
