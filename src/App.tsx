import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured, upsertSupabaseProfile } from './lib/supabase';
import { Navbar } from './components/Navbar';
import { SidebarNav } from './components/SidebarNav';
import { LiveTvView } from './components/LiveTvView';
import { MovieView } from './components/MovieView';
import { SeriesView } from './components/SeriesView';
import { EpgGuideView } from './components/EpgGuideView';
import { FavoritesView } from './components/FavoritesView';
import { HistoryView } from './components/HistoryView';
import { PlaylistsView } from './components/PlaylistsView';
import { SettingsView } from './components/SettingsView';
import { PlaylistModal } from './components/PlaylistModal';
import { SearchModal } from './components/SearchModal';
import { DirectFullscreenPlayer, PLAYER_REMOTE_EVENT, type PlayerRemoteAction, type PlayerSubtitleState } from './components/DirectFullscreenPlayer';
import { LoginScreen } from './components/LoginScreen';
import { MobileRemoteView } from './components/MobileRemoteView';
import { RemoteSync } from './utils/remoteSync';
import { loadAndParseM3u } from './utils/m3uLoader';
import { enterDocumentFullscreen, toggleDocumentFullscreen } from './utils/fullscreen';

import {
  Playlist,
  Channel,
  Movie,
  Series,
  Category,
  Episode,
  ContentTab,
  AppSettings,
  RecentlyWatched,
  UserProfile,
} from './types';

import {
  DEMO_PLAYLIST_ID,
  DINO_XTREAM_PLAYLIST,
  DINO_XTREAM_PLAYLIST_ID,
  M3U8_XTREAM_PLAYLISTS,
  DEMO_CHANNELS,
  DEMO_MOVIES,
  DEMO_SERIES,
  DEMO_LIVE_CATEGORIES,
  DEMO_MOVIE_CATEGORIES,
  DEMO_SERIES_CATEGORIES,
} from './data/demoPlaylist';

import { XtreamClient } from './utils/xtreamClient';
import { isChannelDead, markStreamHealth, useChannelHealth } from './utils/channelHealth';
import { resolveSearchHit, searchAllPlaylists, type GlobalSearchHit } from './utils/globalSearch';
import type { PlaylistLibrary } from './utils/playlistLibrary';
import { registerTizenKeys, isBackKey } from './utils/tizen';
import { buildApiUrl } from './lib/api';
import { ensureFocusableInContext, moveFocusInDirection } from './utils/focusNavigation';

export default function App() {
  // Check if opened as Mobile Remote Controller via ?remote=SESSION_ID
  const urlParams = new URLSearchParams(window.location.search);
  const remoteParam = urlParams.get('remote');

  // Stable Smart TV Session ID
  const [tvSessionId] = useState<string>(() => {
    let saved = localStorage.getItem('dino_tv_session_id');
    if (!saved) {
      saved = `dino-tv-${Math.floor(1000 + Math.random() * 9000)}`;
      localStorage.setItem('dino_tv_session_id', saved);
    }
    return saved;
  });

  // Browsers only allow fullscreen from a user gesture, so the first click, tap or key press
  // on the TV app enters it. Not used on the phone remote.
  useEffect(() => {
    if (remoteParam) return;
    const enter = () => {
      enterDocumentFullscreen();
      window.removeEventListener('pointerdown', enter, true);
      window.removeEventListener('keydown', enter, true);
    };
    window.addEventListener('pointerdown', enter, true);
    window.addEventListener('keydown', enter, true);
    return () => {
      window.removeEventListener('pointerdown', enter, true);
      window.removeEventListener('keydown', enter, true);
    };
  }, [remoteParam]);

  // LocalStorage keys
  const STORAGE_PLAYLISTS = 'ibo_pro_playlists_v1';
  const STORAGE_ACTIVE_PL = 'ibo_pro_active_pl_v1';
  const STORAGE_FAVORITES = 'ibo_pro_favorites_v1';
  const STORAGE_HISTORY = 'ibo_pro_history_v1';
  const STORAGE_SETTINGS = 'ibo_pro_settings_v1';
  const STORAGE_USER = 'ibo_pro_user_v1';

  // User Profile Auth State
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem(STORAGE_USER);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return null;
  });

  // App Settings State
  const [settings, setSettings] = useState<AppSettings>(() => {
    const saved = localStorage.getItem(STORAGE_SETTINGS);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      activePlaylistId: DINO_XTREAM_PLAYLIST_ID,
      defaultAspectRatio: 'auto',
      useServerProxy: false,
      autoPlayNextEpisode: true,
      layoutMode: 'grid',
      parentalEnabled: false,
      parentalPin: '0000',
      tvNavigationMode: false,
      userLanguage: 'en',
      streamUserAgent: 'IPTVSmarters/1.0.0',
      hideOfflineChannels: true,
    };
  });

  // Playlists State
  const [playlists, setPlaylists] = useState<Playlist[]>(() => {
    const builtinM3uById = new Map(M3U8_XTREAM_PLAYLISTS.map((playlist) => [playlist.id, playlist] as const));
    const legacyBuiltinUrls = new Set([
      'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8',
      'https://iptv-org.github.io/iptv/index.category.m3u',
    ]);
    const legacyBrokenM3uHost = 'supabase.co/storage/v1/object/public/tmdb/';

    const saved = localStorage.getItem(STORAGE_PLAYLISTS);
    if (saved) {
      try {
        const parsed: Playlist[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hasDino = parsed.some(
            (p) => p.id === DINO_XTREAM_PLAYLIST_ID || p.credentials?.serverUrl?.includes('line.dino.ws')
          );
          const normalized = parsed
            .filter(
              (p) =>
                p.id !== DEMO_PLAYLIST_ID &&
                p.type !== 'demo' &&
                !legacyBuiltinUrls.has(p.m3uUrl || '') &&
                !p.m3uUrl?.includes(legacyBrokenM3uHost) &&
                !p.m3uUrls?.some((url) => url.includes(legacyBrokenM3uHost))
            )
            .map((p) => {
              const matchingBuiltin = builtinM3uById.get(p.id);

            if (p.id === DINO_XTREAM_PLAYLIST_ID || p.credentials?.serverUrl?.includes('line.dino.ws')) {
              return {
                ...p,
                name: DINO_XTREAM_PLAYLIST.name,
                credentials: DINO_XTREAM_PLAYLIST.credentials,
              };
            }
            if (matchingBuiltin) {
              return {
                ...p,
                id: matchingBuiltin.id,
                name: matchingBuiltin.name,
                type: 'm3u',
                m3uUrl: matchingBuiltin.m3uUrl,
                m3uUrls: matchingBuiltin.m3uUrls,
              };
            }
            return p;
          });

          const builtinPlaylists: Playlist[] = [];
          if (!hasDino) builtinPlaylists.push(DINO_XTREAM_PLAYLIST);

          const normalizedBuiltinIds = new Set(normalized.map((p) => p.id));
          M3U8_XTREAM_PLAYLISTS.forEach((playlist) => {
            if (!normalizedBuiltinIds.has(playlist.id)) {
              builtinPlaylists.push(playlist);
            }
          });

          return [...builtinPlaylists, ...normalized];
        }
      } catch (e) {}
    }
    return [DINO_XTREAM_PLAYLIST, ...M3U8_XTREAM_PLAYLISTS];
  });

  const [activePlaylistId, setActivePlaylistId] = useState<string>(() => {
    const saved = localStorage.getItem(STORAGE_ACTIVE_PL);
    return saved && saved !== DEMO_PLAYLIST_ID ? saved : DINO_XTREAM_PLAYLIST_ID;
  });

  // Active View Tab
  const [activeTab, setActiveTab] = useState<ContentTab>('live');
  const [selectedSeriesForView, setSelectedSeriesForView] = useState<Series | null>(null);

  // Loaded Content Data
  const [channels, setChannels] = useState<Channel[]>(DEMO_CHANNELS);
  const [movies, setMovies] = useState<Movie[]>(DEMO_MOVIES);
  const [seriesList, setSeriesList] = useState<Series[]>(DEMO_SERIES);

  const [categories, setCategories] = useState<{
    live: Category[];
    movie: Category[];
    series: Category[];
  }>({
    live: DEMO_LIVE_CATEGORIES,
    movie: DEMO_MOVIE_CATEGORIES,
    series: DEMO_SERIES_CATEGORIES,
  });

  // Favorites & History
  const [favorites, setFavorites] = useState<string[]>(() => {
    const saved = localStorage.getItem(STORAGE_FAVORITES);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return ['ch-nasa', 'mov-1'];
  });

  const [history, setHistory] = useState<RecentlyWatched[]>(() => {
    const saved = localStorage.getItem(STORAGE_HISTORY);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  // Video Player Modal State
  const [activePlayingItem, setActivePlayingItem] = useState<{
    item: Channel | Movie | Episode;
    title: string;
    subtitle?: string;
    logoOrPoster?: string;
    isLive: boolean;
    playbackKind: 'live' | 'movie' | 'episode';
  } | null>(null);
  const [activeEpisodeSeries, setActiveEpisodeSeries] = useState<Series | null>(null);
  const playlistLoadRequestIdRef = useRef(0);
  const activePlaylistIdRef = useRef(activePlaylistId);
  const catalogRef = useRef({ channels, movies, seriesList });
  catalogRef.current = { channels, movies, seriesList };
  // Fresh values/handlers for the phone-remote search (the remote listener effect is long-lived).
  const remoteSearchCtxRef = useRef<{
    playlists: Playlist[];
    activePlaylistId: string;
    activeLibrary: PlaylistLibrary;
    hideOffline: boolean;
    playChannel: (ch: Channel) => void;
    playMovie: (movie: Movie, playlistId: string) => void;
    openSeries: (series: Series, playlistId: string) => void;
  } | null>(null);
  const remoteSearchGenRef = useRef(0);
  const subtitleRemoteRef = useRef<PlayerSubtitleState>({
    enabled: false,
    inspecting: false,
    selectedId: 'off',
    tracks: [],
  });
  const handleSubtitleState = useCallback((state: PlayerSubtitleState) => {
    subtitleRemoteRef.current = state;
  }, []);

  // Modals Visibility
  const [showAddPlaylistModal, setShowAddPlaylistModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [contentOverlayOpen, setContentOverlayOpen] = useState(false);

  const navigationRef = useRef({
    activePlayingItem,
    activeTab,
    showSearchModal,
    showAddPlaylistModal,
    selectedSeriesForView,
  });
  navigationRef.current = {
    activePlayingItem,
    activeTab,
    showSearchModal,
    showAddPlaylistModal,
    selectedSeriesForView,
  };
  const goBackInAppRef = useRef(() => {});
  const goHomeInAppRef = useRef(() => {});
  const skipPlaybackRef = useRef((_direction: 'NEXT' | 'PREV') => {});

  // Save changes to localStorage safely
  useEffect(() => {
    if (remoteParam || !isSupabaseConfigured || !supabase) return;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const user = session?.user;
      if (user) {
        window.setTimeout(() => {
          void upsertSupabaseProfile(user);
        }, 0);
        const profile: UserProfile = {
          uid: user.id,
          email: user.email || '',
          name: user.user_metadata?.name || user.email?.split('@')[0] || 'User',
          token: session.access_token,
          authProvider: 'supabase',
        };
        setUserProfile(profile);
        localStorage.setItem(STORAGE_USER, JSON.stringify(profile));
        return;
      }

      if (event === 'SIGNED_OUT') {
        setUserProfile((current) => {
          if (current?.authProvider === 'supabase' || current?.authProvider === 'firebase') {
            localStorage.removeItem(STORAGE_USER);
            return null;
          }
          return current;
        });
      }
    });

    return () => subscription.unsubscribe();
  }, [remoteParam]);

  useEffect(() => {
    try {
      const sanitizedPlaylists = playlists.map((p) => {
        // Strip heavy raw m3uContent string to keep localStorage small and fast
        const { m3uContent, ...rest } = p;
        return rest;
      });
      localStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(sanitizedPlaylists));
    } catch (e) {
      console.warn('Could not save playlists to localStorage:', e);
    }
  }, [playlists]);

  useEffect(() => {
    localStorage.setItem(STORAGE_ACTIVE_PL, activePlaylistId);
  }, [activePlaylistId]);

  useEffect(() => {
    activePlaylistIdRef.current = activePlaylistId;
  }, [activePlaylistId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_FAVORITES, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem(STORAGE_HISTORY, JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(settings));
  }, [settings]);

  // Load Content for Active Playlist
  const loadPlaylistContent = async (playlist: Playlist) => {
    const requestId = ++playlistLoadRequestIdRef.current;
    const isStaleRequest = () =>
      playlistLoadRequestIdRef.current !== requestId || activePlaylistIdRef.current !== playlist.id;

    if (playlist.type === 'demo') {
      if (isStaleRequest()) return;
      setChannels(DEMO_CHANNELS);
      setMovies(DEMO_MOVIES);
      setSeriesList(DEMO_SERIES);
      setCategories({
        live: DEMO_LIVE_CATEGORIES,
        movie: DEMO_MOVIE_CATEGORIES,
        series: DEMO_SERIES_CATEGORIES,
      });
      return;
    }

    if (playlist.type === 'm3u' && (playlist.m3uUrl || playlist.m3uUrls?.length)) {
      try {
        const sourceUrls = playlist.m3uUrls?.length ? playlist.m3uUrls : [playlist.m3uUrl!];
        const parsed = await loadAndParseM3u(sourceUrls, playlist.id);

        if (isStaleRequest()) return;
        setChannels(parsed.channels);
        setMovies(parsed.movies);
        setSeriesList(parsed.series);
        setCategories(parsed.categories);

        setPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlist.id
              ? {
                  ...p,
                  liveCount: parsed.channels.length,
                  movieCount: parsed.movies.length,
                  seriesCount: parsed.series.length,
                  lastUpdated: Date.now(),
                }
              : p
          )
        );
      } catch (e) {
        console.error('Error syncing M3U content:', e);
        if (isStaleRequest()) return;
        setChannels([]);
        setMovies([]);
        setSeriesList([]);
        setCategories({
          live: [{ id: 'all', name: 'All Channels', type: 'live', count: 0 }],
          movie: [{ id: 'all-movies', name: 'All Movies', type: 'movie', count: 0 }],
          series: [{ id: 'all-series', name: 'All Series', type: 'series', count: 0 }],
        });
      }
      return;
    }

    if (playlist.type === 'xtream' && playlist.credentials) {
      const client = new XtreamClient(playlist.credentials);

      try {
        const [auth, liveCats, liveStreams] = await Promise.all([
          client.authenticate(),
          client.getLiveCategories(),
          client.getLiveStreams(),
        ]);

        if (isStaleRequest()) return;
        setChannels(liveStreams);
        setCategories((prev) => ({
          ...prev,
          live: liveCats,
        }));

        // Update counts in playlist card
        setPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlist.id
              ? {
                  ...p,
                  liveCount: liveStreams.length,
                  lastUpdated: Date.now(),
                  maxConnections: Number(auth.userInfo?.max_connections) || p.maxConnections,
                  activeConnections: Number(auth.userInfo?.active_cons) || 0,
                }
              : p
          )
        );

        const [vodCats, vodStreams] = await Promise.all([
          client.getVodCategories(),
          client.getVodStreams(),
        ]);

        if (isStaleRequest()) return;
        setMovies(vodStreams);
        setCategories((prev) => ({
          ...prev,
          movie: vodCats,
        }));

        setPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlist.id
              ? {
                  ...p,
                  movieCount: vodStreams.length,
                  lastUpdated: Date.now(),
                }
              : p
          )
        );

        const [seriesCats, sList] = await Promise.all([
          client.getSeriesCategories(),
          client.getSeriesList(),
        ]);

        if (isStaleRequest()) return;
        setSeriesList(sList);
        setCategories((prev) => ({
          ...prev,
          series: seriesCats,
        }));

        setPlaylists((prev) =>
          prev.map((p) =>
            p.id === playlist.id
              ? {
                  ...p,
                  seriesCount: sList.length,
                  lastUpdated: Date.now(),
                }
              : p
          )
        );
      } catch (e) {
        console.error('Error syncing Xtream content:', e);
        if (isStaleRequest()) return;
      }
    }
  };

  useEffect(() => {
    const activePl = playlists.find((p) => p.id === activePlaylistId) || playlists[0];
    if (activePl) {
      loadPlaylistContent(activePl);
    }
  }, [activePlaylistId]);

  // Global Smart TV remote keys registration & Back key navigation stack
  useEffect(() => {
    registerTizenKeys();

    try {
      window.history.pushState({ app: 'iptv' }, '', window.location.href);
    } catch (e) {}

    const handlePopState = () => {
      try {
        window.history.pushState({ app: 'iptv' }, '', window.location.href);
      } catch (e) {}
      goBackInAppRef.current();
    };

    const handleGlobalTvBack = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        e.stopPropagation();
        goBackInAppRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('keydown', handleGlobalTvBack);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('keydown', handleGlobalTvBack);
    };
  }, []);

  // Handler: Select Playlist Profile
  const handleSelectPlaylist = (playlistId: string) => {
    setActivePlaylistId(playlistId);
    setSettings((prev) => ({ ...prev, activePlaylistId: playlistId }));
  };

  // Handler: Add New Playlist Profile
  const handleAddPlaylist = (
    newPlaylist: Playlist,
    newChannels: Channel[],
    newMovies: Movie[],
    newSeries: Series[],
    newCats: { live: Category[]; movie: Category[]; series: Category[] }
  ) => {
    setPlaylists((prev) => [...prev, newPlaylist]);
    setActivePlaylistId(newPlaylist.id);

    if (newPlaylist.type !== 'demo') {
      setChannels(newChannels);
      setMovies(newMovies);
      setSeriesList(newSeries);
      setCategories(newCats);
    }
  };

  // Handler: Delete Playlist Profile
  const handleDeletePlaylist = (id: string) => {
    const updated = playlists.filter((p) => p.id !== id);
    setPlaylists(updated);
    if (activePlaylistId === id) {
      const fallback = updated[0];
      if (!fallback) {
        setActivePlaylistId('');
        return;
      }
      setActivePlaylistId(fallback.id);
    }
  };

  // Handler: Toggle Favorite
  const handleToggleFavorite = (itemId: string) => {
    setFavorites((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  // Handler: Add to Recently Watched History
  const addToHistory = (
    type: 'live' | 'movie' | 'series',
    title: string,
    subtitle: string | undefined,
    logoOrPoster: string,
    streamUrl: string,
    itemData: Channel | Movie | Episode
  ) => {
    const newEntry: RecentlyWatched = {
      id: `history-${Date.now()}`,
      type,
      title,
      subtitle,
      posterOrLogo: logoOrPoster,
      streamUrl,
      timestamp: Date.now(),
      itemData,
    };

    try {
      setHistory((prev) => [newEntry, ...prev.filter((h) => h.title !== title)].slice(0, 30));
    } catch (e) {
      console.warn('Could not save watch history:', e);
    }
  };

  // Play Actions
  const getActiveXtreamClient = () => {
    const activePl = playlists.find((p) => p.id === activePlaylistId);
    if (activePl?.type === 'xtream' && activePl.credentials) {
      return new XtreamClient(activePl.credentials);
    }
    return null;
  };

  const handlePlayChannel = (ch: Channel) => {
    setActiveEpisodeSeries(null);
    addToHistory('live', ch.name, ch.categoryName, ch.logo, ch.streamUrl, ch);
    setActivePlayingItem({
      item: ch,
      title: ch.name,
      subtitle: ch.categoryName,
      logoOrPoster: ch.logo,
      isLive: true,
      playbackKind: 'live',
    });
  };

  const handlePlayMovie = async (movie: Movie) => {
    setActiveEpisodeSeries(null);
    addToHistory('movie', movie.name, movie.genre, movie.poster, movie.streamUrl, movie);
    let movieForPlayback = movie;

    if (typeof movie.subtitles === 'undefined') {
      const client = getActiveXtreamClient();
      if (client) {
        const vodInfo = await client.getVodInfo(movie.id);
        movieForPlayback = {
          ...movie,
          name: movie.name || (vodInfo as { name?: string }).name || movie.name,
          subtitles: vodInfo.subtitles,
        };
        setMovies((prev) => prev.map((entry) => (entry.id === movie.id ? movieForPlayback : entry)));
      }
    }

    setActivePlayingItem({
      item: movieForPlayback,
      title: movieForPlayback.name,
      subtitle: `${movie.year || ''} • ${movie.genre || 'Cinema VOD'}`.replace(/^ • /, ''),
      logoOrPoster: movieForPlayback.poster,
      isLive: false,
      playbackKind: 'movie',
    });
  };

  const handlePlayEpisode = (series: Series, ep: Episode) => {
    setActiveEpisodeSeries(series);
    addToHistory('series', `${series.name} - ${ep.title}`, `S${ep.seasonNum}:E${ep.episodeNum}`, ep.thumbnail || series.cover, ep.streamUrl, ep);
    setActivePlayingItem({
      item: ep,
      title: `${series.name}: ${ep.title}`,
      subtitle: `Season ${ep.seasonNum} Episode ${ep.episodeNum}`,
      logoOrPoster: ep.thumbnail || series.cover,
      isLive: false,
      playbackKind: 'episode',
    });
  };

  // Channel Next/Prev in Player (skips channels hidden as offline)
  const stepChannel = (direction: 1 | -1) => {
    if (!activePlayingItem || !activePlayingItem.isLive || visibleChannels.length === 0) return;
    const curId = activePlayingItem.item.id;
    const visibleIds = new Set(visibleChannels.map((c) => c.id));
    const idx = channels.findIndex((c) => c.id === curId);
    if (idx === -1) {
      handlePlayChannel(direction === 1 ? visibleChannels[0] : visibleChannels[visibleChannels.length - 1]);
      return;
    }
    for (let step = 1; step <= channels.length; step += 1) {
      const candidate = channels[(idx + direction * step + channels.length * step) % channels.length];
      if (visibleIds.has(candidate.id)) {
        handlePlayChannel(candidate);
        return;
      }
    }
  };

  const handleNextChannel = () => stepChannel(1);
  const handlePrevChannel = () => stepChannel(-1);

  const handleNextEpisode = () => {
    if (!activePlayingItem || activePlayingItem.isLive || !activeEpisodeSeries) return;

    const currentEpisode = activePlayingItem.item as Episode;
    const episodes = activeEpisodeSeries.seasons
      .slice()
      .sort((a, b) => a.seasonNum - b.seasonNum)
      .flatMap((season) =>
        season.episodes.slice().sort((a, b) => a.episodeNum - b.episodeNum)
      );

    if (episodes.length === 0) return;

    const currentIndex = episodes.findIndex((ep) => ep.id === currentEpisode.id);
    const nextEpisode =
      currentIndex >= 0 && currentIndex < episodes.length - 1
        ? episodes[currentIndex + 1]
        : episodes[0];

    handlePlayEpisode(activeEpisodeSeries, nextEpisode);
  };

  const handlePrevEpisode = () => {
    if (!activePlayingItem || activePlayingItem.isLive || !activeEpisodeSeries) return;

    const currentEpisode = activePlayingItem.item as Episode;
    const episodes = activeEpisodeSeries.seasons
      .slice()
      .sort((a, b) => a.seasonNum - b.seasonNum)
      .flatMap((season) =>
        season.episodes.slice().sort((a, b) => a.episodeNum - b.episodeNum)
      );

    if (episodes.length === 0) return;

    const currentIndex = episodes.findIndex((ep) => ep.id === currentEpisode.id);
    const prevEpisode =
      currentIndex > 0
        ? episodes[currentIndex - 1]
        : episodes[episodes.length - 1];

    handlePlayEpisode(activeEpisodeSeries, prevEpisode);
  };

  const skipPlayback = (direction: 'NEXT' | 'PREV') => {
    const playing = navigationRef.current.activePlayingItem;
    if (!playing) return;

    if (playing.playbackKind === 'episode') {
      if (direction === 'NEXT') handleNextEpisode();
      else handlePrevEpisode();
      return;
    }

    if (playing.isLive) {
      if (direction === 'NEXT') handleNextChannel();
      else handlePrevChannel();
    }
  };

  const goBackInApp = () => {
    const nav = navigationRef.current;
    if (nav.activePlayingItem) {
      setActivePlayingItem(null);
      setActiveEpisodeSeries(null);
      return;
    }
    if (nav.showSearchModal) {
      setShowSearchModal(false);
      return;
    }
    if (nav.showAddPlaylistModal) {
      setShowAddPlaylistModal(false);
      return;
    }
    if (nav.selectedSeriesForView) {
      setSelectedSeriesForView(null);
      return;
    }
    if (nav.activeTab !== 'live') {
      setActiveTab('live');
    }
  };
  const goHomeInApp = () => {
    window.dispatchEvent(new CustomEvent('ibo-go-home'));
    setActivePlayingItem(null);
    setActiveEpisodeSeries(null);
    setShowSearchModal(false);
    setShowAddPlaylistModal(false);
    setSelectedSeriesForView(null);
    setActiveTab('live');
    window.setTimeout(() => ensureFocusableInContext(), 80);
  };
  goBackInAppRef.current = goBackInApp;
  goHomeInAppRef.current = goHomeInApp;
  skipPlaybackRef.current = skipPlayback;

  // Fetch Series Details for Xtream
  const handleFetchSeriesDetails = async (seriesId: string) => {
    const activePl = playlists.find((p) => p.id === activePlaylistId);
    if (activePl?.type === 'xtream' && activePl.credentials) {
      const client = new XtreamClient(activePl.credentials);
      return await client.getSeriesDetails(seriesId);
    }
    return [];
  };

  const handleLogin = (user: UserProfile) => {
    setUserProfile(user);
    localStorage.setItem(STORAGE_USER, JSON.stringify(user));

    // If user logged in directly with Xtream credentials, auto-add or select that playlist
    if (user.xtreamCreds) {
      const existing = playlists.find(
        (p) =>
          p.credentials?.username === user.xtreamCreds?.username &&
          p.credentials?.serverUrl === user.xtreamCreds?.serverUrl
      );
      if (existing) {
        handleSelectPlaylist(existing.id);
      } else {
        const newPl: Playlist = {
          id: `pl_xtream_${Date.now()}`,
          name: `${user.name} Xtream`,
          type: 'xtream',
          credentials: user.xtreamCreds,
          createdAt: Date.now(),
          liveCount: 0,
          movieCount: 0,
          seriesCount: 0,
        };
        const updated = [newPl, ...playlists];
        setPlaylists(updated);
        localStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(updated));
        handleSelectPlaylist(newPl.id);
      }
    }
  };

  const handleLogout = () => {
    if (supabase) {
      void supabase.auth.signOut();
    }
    setUserProfile(null);
    setShowSearchModal(false);
    localStorage.removeItem(STORAGE_USER);
  };

  // RemoteSync Controller Listener for Smart TV mode
  useEffect(() => {
    if (remoteParam || !userProfile) return;

    const sync = new RemoteSync(tvSessionId);

    // Periodically broadcast TV state to connected mobile remote
    const broadcastState = () => {
      const nav = navigationRef.current;
      const subtitles = subtitleRemoteRef.current;
      const remoteCtx = remoteSearchCtxRef.current;
      sync.sendCommand('TV_STATE_UPDATE', {
        playlists: remoteCtx?.playlists.map((pl) => ({ id: pl.id, name: pl.name })),
        activePlaylistId: remoteCtx?.activePlaylistId,
        hideOfflineChannels: remoteCtx?.hideOffline,
        userProfile,
        activeTab: nav.activeTab,
        playingItemTitle: nav.activePlayingItem?.item.name,
        isPlaying: !!nav.activePlayingItem,
        playbackKind: nav.activePlayingItem?.playbackKind || null,
        subtitlesEnabled: subtitles.enabled,
        subtitleTracks: subtitles.tracks,
        selectedSubtitleId: subtitles.selectedId,
        subtitleInspecting: subtitles.inspecting,
      });
    };

    broadcastState();
    const interval = setInterval(broadcastState, 2000);

    sync.onCommand((cmd) => {
      if (cmd.type === 'PAIR_REQUEST') {
        broadcastState();
      } else if (cmd.type === 'LOGIN_SUCCESS' && cmd.payload) {
        sync.acknowledgePendingLogin(cmd.id);
        handleLogin(cmd.payload);
      } else if (cmd.type === 'NAVIGATE_TAB' && cmd.payload?.tab) {
        setActiveTab(cmd.payload.tab);
        window.setTimeout(() => {
          ensureFocusableInContext();
        }, 50);
      } else if (cmd.type === 'DPAD_KEY' && cmd.payload?.key) {
        const key = cmd.payload.key;
        const sendPlayerRemote = (action: PlayerRemoteAction) => {
          window.dispatchEvent(new CustomEvent(PLAYER_REMOTE_EVENT, { detail: { action } }));
        };

        if (key === 'Back') {
          goBackInAppRef.current();
        } else if (key === 'Enter' || key === 'OK') {
          const playing = navigationRef.current.activePlayingItem;
          if (playing) {
            const player = document.querySelector('[data-player-root="true"]');
            const chromeWasHidden = player?.getAttribute('data-player-chrome') === 'hidden';
            sendPlayerRemote('REVEAL');
            if (chromeWasHidden) return;
          }
          ensureFocusableInContext();
          window.requestAnimationFrame(() => {
            const focused = document.activeElement;
            if (focused instanceof HTMLElement && 'click' in focused) {
              focused.click();
              window.setTimeout(() => ensureFocusableInContext(), 80);
            } else if (!navigationRef.current.activePlayingItem) {
              moveFocusInDirection('Down');
            }
          });
        } else if (key === 'Search') {
          if (!navigationRef.current.activePlayingItem) setShowSearchModal(true);
        } else {
          const directionMap: Record<string, 'Up' | 'Down' | 'Left' | 'Right'> = {
            Up: 'Up',
            Down: 'Down',
            Left: 'Left',
            Right: 'Right',
          };
          const direction = directionMap[key];
          if (direction) {
            if (navigationRef.current.activePlayingItem) {
              const player = document.querySelector('[data-player-root="true"]');
              const chromeWasHidden = player?.getAttribute('data-player-chrome') === 'hidden';
              sendPlayerRemote('REVEAL');
              if (chromeWasHidden) return;
              window.setTimeout(() => {
                ensureFocusableInContext();
                moveFocusInDirection(direction);
              }, 60);
            } else {
              ensureFocusableInContext();
              moveFocusInDirection(direction);
            }
          }
        }
      } else if (cmd.type === 'CHANNEL_CHANGE') {
        if (cmd.payload?.action === 'NEXT' || cmd.payload?.action === 'PREV') {
          skipPlaybackRef.current(cmd.payload.action);
        }
      } else if (cmd.type === 'VOLUME_CHANGE') {
        const action = cmd.payload?.action;
        const playerAction: PlayerRemoteAction | null =
          action === 'UP' ? 'VOLUME_UP' : action === 'DOWN' ? 'VOLUME_DOWN' : action === 'MUTE' ? 'MUTE' : null;
        if (playerAction) {
          window.dispatchEvent(new CustomEvent(PLAYER_REMOTE_EVENT, { detail: { action: playerAction } }));
        }
      } else if (cmd.type === 'PLAYER_CONTROL') {
        const action = cmd.payload?.action;
        if (action === 'CLOSE') {
          setActivePlayingItem(null);
        } else if (action === 'TOGGLE_PLAY') {
          window.dispatchEvent(new CustomEvent(PLAYER_REMOTE_EVENT, { detail: { action: 'TOGGLE_PLAY' } }));
        } else if (action === 'SEEK_FORWARD') {
          window.dispatchEvent(new CustomEvent(PLAYER_REMOTE_EVENT, { detail: { action: 'SEEK_FORWARD' } }));
        } else if (action === 'SEEK_BACK') {
          window.dispatchEvent(new CustomEvent(PLAYER_REMOTE_EVENT, { detail: { action: 'SEEK_BACK' } }));
        } else if (action === 'TOGGLE_FULLSCREEN') {
          toggleDocumentFullscreen();
        } else if (action === 'SET_SUBTITLE') {
          window.dispatchEvent(
            new CustomEvent(PLAYER_REMOTE_EVENT, {
              detail: { action: 'SET_SUBTITLE', subtitleId: String(cmd.payload?.subtitleId || 'off') },
            })
          );
        }
      } else if (cmd.type === 'SEARCH_QUERY') {
        // Searches every playlist on THIS (main) device, hiding channels that are offline or
        // can't play here – the phone only shows the results.
        const query = String(cmd.payload?.query || '').trim();
        const ctx = remoteSearchCtxRef.current;
        if (!ctx) return;
        const gen = ++remoteSearchGenRef.current;
        const isCancelled = () => remoteSearchGenRef.current !== gen;
        const send = (results: GlobalSearchHit[], done: boolean) => {
          if (!isCancelled()) sync.sendCommand('SEARCH_RESULTS', { query: query.toLowerCase(), results, done });
        };
        void searchAllPlaylists({
          playlists: ctx.playlists,
          activePlaylistId: ctx.activePlaylistId,
          activeLibrary: ctx.activeLibrary,
          query,
          hideOffline: ctx.hideOffline,
          onPartial: (hits) => send(hits, false),
          isCancelled,
        })
          .then((hits) => send(hits, true))
          .catch(() => send([], true));
      } else if (cmd.type === 'PLAY_SEARCH_ITEM' && cmd.payload?.id) {
        const ctx = remoteSearchCtxRef.current;
        if (!ctx) return;
        const hit = {
          kind: cmd.payload.kind as GlobalSearchHit['kind'],
          id: String(cmd.payload.id),
          playlistId: String(cmd.payload.playlistId || ctx.activePlaylistId),
        };
        void resolveSearchHit(hit, ctx.playlists, ctx.activePlaylistId, ctx.activeLibrary).then((item) => {
          const fresh = remoteSearchCtxRef.current || ctx;
          if (!item) return;
          setShowSearchModal(false);
          if (hit.kind === 'live') fresh.playChannel(item as Channel);
          else if (hit.kind === 'movie') fresh.playMovie(item as Movie, hit.playlistId);
          else fresh.openSeries(item as Series, hit.playlistId);
        });
      } else if (cmd.type === 'SELECT_PLAYLIST' && cmd.payload?.id) {
        const ctx = remoteSearchCtxRef.current;
        const id = String(cmd.payload.id);
        if (!ctx || id === ctx.activePlaylistId || !ctx.playlists.some((pl) => pl.id === id)) return;
        // Clear whatever covers the screen, so the new playlist is what shows up on the main device.
        setActivePlayingItem(null);
        setActiveEpisodeSeries(null);
        setShowSearchModal(false);
        setSelectedSeriesForView(null);
        handleSelectPlaylist(id);
        window.setTimeout(broadcastState, 200);
      } else if (cmd.type === 'SET_HIDE_OFFLINE') {
        setSettings((prev) => ({ ...prev, hideOfflineChannels: !!cmd.payload?.enabled }));
        window.setTimeout(broadcastState, 200);
      } else if (cmd.type === 'GO_HOME') {
        goHomeInAppRef.current();
      } else if (cmd.type === 'LOGOUT') {
        handleLogout();
      }
    });

    return () => {
      clearInterval(interval);
      sync.destroy();
    };
  }, [remoteParam, tvSessionId, userProfile]);

  useEffect(() => {
    if (remoteParam || !userProfile) return;

    const timer = window.setTimeout(() => {
      ensureFocusableInContext();
    }, 120);

    return () => window.clearTimeout(timer);
  }, [remoteParam, userProfile, activeTab, activePlayingItem, showSearchModal, showAddPlaylistModal, selectedSeriesForView]);

  if (remoteParam) {
    return <MobileRemoteView sessionId={remoteParam} />;
  }

  // Hide channels whose stream is offline (public M3U playlists only – probing a paid
  // Xtream line would use up its connection limit).
  const activePlaylistType = playlists.find((p) => p.id === activePlaylistId)?.type;
  const offlineFilterEnabled = settings.hideOfflineChannels !== false && activePlaylistType === 'm3u';
  const [onScreenChannels, setOnScreenChannels] = useState<Channel[]>([]);
  const { version: healthVersion, checking: checkingChannels } = useChannelHealth(
    channels,
    offlineFilterEnabled,
    activeTab === 'live' ? onScreenChannels : []
  );

  const visibleChannels = useMemo(
    () => (offlineFilterEnabled ? channels.filter((c) => !isChannelDead(c.streamUrl)) : channels),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [channels, offlineFilterEnabled, healthVersion]
  );

  const visibleLiveCategories = useMemo(() => {
    if (!offlineFilterEnabled) return categories.live;
    const counts = new Map<string, number>();
    for (const c of visibleChannels) counts.set(c.categoryId, (counts.get(c.categoryId) || 0) + 1);
    return categories.live
      .map((cat) => (cat.id === 'all' ? { ...cat, count: visibleChannels.length } : { ...cat, count: counts.get(cat.id) || 0 }))
      .filter((cat) => cat.id === 'all' || cat.count > 0);
  }, [categories.live, visibleChannels, offlineFilterEnabled]);

  const activeLibrary = useMemo(
    () => ({ channels: visibleChannels, movies, series: seriesList }),
    [visibleChannels, movies, seriesList]
  );

  remoteSearchCtxRef.current = {
    playlists,
    activePlaylistId,
    activeLibrary,
    hideOffline: settings.hideOfflineChannels !== false,
    playChannel: (ch) => handlePlayChannel(ch),
    playMovie: (movie, playlistId) => {
      if (playlistId !== activePlaylistId) {
        handleSelectPlaylist(playlistId);
        void handlePlayMovie({ ...movie, subtitles: movie.subtitles ?? [] });
        return;
      }
      void handlePlayMovie(movie);
    },
    openSeries: (series, playlistId) => {
      if (playlistId !== activePlaylistId) handleSelectPlaylist(playlistId);
      setSelectedSeriesForView(series);
      setActiveTab('series');
    },
  };

  if (!userProfile) {
    return <LoginScreen onLogin={handleLogin} sessionId={tvSessionId} />;
  }

  const currentPlaylist = playlists.find((p) => p.id === activePlaylistId) || null;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-background font-sans text-foreground select-none">

      {/* Top Navbar */}
      <Navbar
        playlists={playlists}
        activePlaylist={currentPlaylist}
        onSelectPlaylist={handleSelectPlaylist}
        onOpenSearch={() => setShowSearchModal(true)}
        settings={settings}
        onUpdateSettings={(newVal) => setSettings((prev) => ({ ...prev, ...newVal }))}
        onLogout={handleLogout}
        hidden={Boolean(activePlayingItem) || contentOverlayOpen}
      />

      {/* Main App Body */}
      <div className="flex-1 flex overflow-hidden z-10 relative">
        {/* Left Sidebar */}
        <SidebarNav
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          favoritesCount={favorites.length}
          historyCount={history.length}
          liveCount={channels.length}
          movieCount={movies.length}
          seriesCount={seriesList.length}
          userProfile={userProfile}
        />

        {/* Center Content View Canvas */}
        <main className="relative flex-1 overflow-hidden bg-background">
          {activeTab === 'live' && (
            <LiveTvView
              channels={visibleChannels}
              categories={visibleLiveCategories}
              checkingChannels={offlineFilterEnabled && checkingChannels}
              onVisibleChannelsChange={setOnScreenChannels}
              onPlayChannel={handlePlayChannel}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              settings={settings}
            />
          )}

          {activeTab === 'movies' && (
            <MovieView
              movies={movies}
              categories={categories.movie}
              onPlayMovie={handlePlayMovie}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onOverlayChange={setContentOverlayOpen}
            />
          )}

          {activeTab === 'series' && (
            <SeriesView
              seriesList={seriesList}
              categories={categories.series}
              onPlayEpisode={handlePlayEpisode}
              favorites={favorites}
              onToggleFavorite={handleToggleFavorite}
              onFetchSeriesDetails={handleFetchSeriesDetails}
              initialSeries={selectedSeriesForView}
              onClearInitialSeries={() => setSelectedSeriesForView(null)}
              onOverlayChange={setContentOverlayOpen}
            />
          )}

          {activeTab === 'epg' && (
            <EpgGuideView channels={visibleChannels} onPlayChannel={handlePlayChannel} />
          )}

          {activeTab === 'favorites' && (
            <FavoritesView
              favoriteChannels={channels.filter((c) => favorites.includes(c.id))}
              favoriteMovies={movies.filter((m) => favorites.includes(m.id))}
              favoriteSeries={seriesList.filter((s) => favorites.includes(s.id))}
              onPlayChannel={handlePlayChannel}
              onPlayMovie={handlePlayMovie}
              onSelectSeries={(s) => {
                setSelectedSeriesForView(s);
                setActiveTab('series');
              }}
              onToggleFavorite={handleToggleFavorite}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              history={history}
              onPlayItem={(histItem) => {
                if (histItem.type === 'live') handlePlayChannel(histItem.itemData as Channel);
                else if (histItem.type === 'movie') handlePlayMovie(histItem.itemData as Movie);
                else if (histItem.type === 'series') {
                  const ep = histItem.itemData as Episode;
                  const s = seriesList.find((ser) => ser.id === ep.seriesId) || DEMO_SERIES[0];
                  handlePlayEpisode(s, ep);
                }
              }}
              onClearHistory={() => setHistory([])}
            />
          )}

          {activeTab === 'playlists' && (
            <PlaylistsView
              playlists={playlists}
              activePlaylistId={activePlaylistId}
              onSelectPlaylist={handleSelectPlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onOpenAddModal={() => setShowAddPlaylistModal(true)}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={(newVal) => setSettings((prev) => ({ ...prev, ...newVal }))}
              onClearCache={() => {
                localStorage.clear();
                window.location.reload();
              }}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Add Playlist Profile Modal */}
      {showAddPlaylistModal && (
        <PlaylistModal
          onClose={() => setShowAddPlaylistModal(false)}
          onAddPlaylist={handleAddPlaylist}
        />
      )}

      {/* Global Search Modal */}
      {showSearchModal && (
        <SearchModal
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          activeLibrary={activeLibrary}
          hideOfflineChannels={settings.hideOfflineChannels !== false}
          suspended={!!activePlayingItem}
          onClose={() => setShowSearchModal(false)}
          // Live channels play directly; the active playlist stays as it is, and search comes back when the player closes.
          onPlayChannel={(ch) => handlePlayChannel(ch)}
          onPlayMovie={(movie, playlistId) => {
            if (playlistId !== activePlaylistId) {
              handleSelectPlaylist(playlistId);
              // Skip the subtitle lookup: it would still go to the previously active Xtream server.
              void handlePlayMovie({ ...movie, subtitles: movie.subtitles ?? [] });
              return;
            }
            void handlePlayMovie(movie);
          }}
          onSelectSeries={(s, playlistId) => {
            if (playlistId !== activePlaylistId) handleSelectPlaylist(playlistId);
            setSelectedSeriesForView(s);
            setActiveTab('series');
          }}
        />
      )}

      {/* Fullscreen-preserving direct stream player */}
      {activePlayingItem && (
        <DirectFullscreenPlayer
          item={activePlayingItem.item}
          title={activePlayingItem.title}
          subtitle={activePlayingItem.subtitle}
          logoOrPoster={activePlayingItem.logoOrPoster}
          isLive={activePlayingItem.isLive}
          onClose={() => {
            setActivePlayingItem(null);
            setActiveEpisodeSeries(null);
          }}
          onNextChannel={
            activePlayingItem.playbackKind === 'live'
              ? handleNextChannel
              : activePlayingItem.playbackKind === 'episode'
                ? handleNextEpisode
                : undefined
          }
          onPrevChannel={
            activePlayingItem.playbackKind === 'live'
              ? handlePrevChannel
              : activePlayingItem.playbackKind === 'episode'
                ? handlePrevEpisode
                : undefined
          }
          playbackKind={activePlayingItem.playbackKind}
          onSubtitleState={handleSubtitleState}
          useServerProxy={settings.useServerProxy}
          onStreamFailed={
            // Search can play channels from any playlist, so this depends on the channel, not on the
            // active playlist. A failure on a paid Xtream line may just mean its connection limit is hit.
            activePlayingItem.playbackKind === 'live' &&
            settings.hideOfflineChannels !== false &&
            !activePlayingItem.item.id.startsWith('xtream-live-')
              ? (url) => markStreamHealth(url, false)
              : undefined
          }
        />
      )}

    </div>
  );
}
