export type PlaylistType = 'xtream' | 'm3u' | 'demo';

export interface XtreamCredentials {
  serverUrl: string;
  username: string;
  password: string;
}

export interface Playlist {
  id: string;
  name: string;
  type: PlaylistType;
  credentials?: XtreamCredentials;
  m3uUrl?: string;
  m3uUrls?: string[];
  m3uContent?: string;
  createdAt: number;
  lastUpdated?: number;
  liveCount: number;
  movieCount: number;
  seriesCount: number;
  expirationDate?: string;
  maxConnections?: number;
  activeConnections?: number;
}

export interface Channel {
  id: string;
  name: string;
  num?: number;
  categoryId: string;
  categoryName: string;
  logo: string;
  streamUrl: string;
  streamType?: string; // 'hls' | 'ts'
  epgChannelId?: string;
  isFavorite?: boolean;
  currentProgram?: EpgProgram;
  nextProgram?: EpgProgram;
}

export interface EpgProgram {
  id: string;
  channelId: string;
  title: string;
  description: string;
  startTime: string; // ISO string or format 'YYYY-MM-DD HH:mm:ss'
  endTime: string;
  startMinutes?: number;
  endMinutes?: number;
  category?: string;
  progress?: number; // 0 - 100 percentage
}

export interface Movie {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  poster: string;
  backdrop?: string;
  streamUrl: string;
  rating?: string | number;
  year?: string | number;
  duration?: string;
  plot?: string;
  director?: string;
  cast?: string;
  genre?: string;
  isFavorite?: boolean;
  addedAt?: string;
  progressSeconds?: number;
  subtitles?: SubtitleTrack[];
}

export interface Episode {
  id: string;
  seriesId: string;
  seasonNum: number;
  episodeNum: number;
  title: string;
  overview?: string;
  thumbnail?: string;
  streamUrl: string;
  duration?: string;
  rating?: string | number;
  addedAt?: string;
  progressSeconds?: number;
  subtitles?: SubtitleTrack[];
}

export interface Season {
  seasonNum: number;
  name: string;
  episodeCount: number;
  episodes: Episode[];
}

export interface Series {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  cover: string;
  backdrop?: string;
  rating?: string | number;
  year?: string | number;
  plot?: string;
  director?: string;
  cast?: string;
  genre?: string;
  seasons: Season[];
  isFavorite?: boolean;
  addedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'live' | 'movie' | 'series';
  count: number;
  icon?: string;
}

export interface SubtitleTrack {
  id: string;
  label: string;
  url: string;
  language?: string;
  format?: 'srt' | 'vtt';
  isDefault?: boolean;
}

export interface UserProfile {
  uid?: string;
  email: string;
  name: string;
  token: string;
  authProvider?: 'supabase' | 'firebase' | 'xtream' | 'demo' | 'local';
  xtreamCreds?: XtreamCredentials;
}

export type ContentTab = 'live' | 'movies' | 'series' | 'epg' | 'favorites' | 'history' | 'playlists' | 'settings';

export type AspectRatioOption = 'auto' | '16:9' | '4:3' | 'fill' | 'zoom';

export interface AppSettings {
  activePlaylistId: string | null;
  defaultAspectRatio: AspectRatioOption;
  useServerProxy: boolean;
  autoPlayNextEpisode: boolean;
  layoutMode: 'grid' | 'list' | 'compact';
  parentalEnabled: boolean;
  parentalPin: string;
  tvNavigationMode: boolean; // enables keyboard directional focus highlighting
  userLanguage: string;
  streamUserAgent: string;
  hideOfflineChannels?: boolean; // hide M3U channels whose stream does not respond (default on)
}

export interface RecentlyWatched {
  id: string; // unique item id
  type: 'live' | 'movie' | 'series';
  title: string;
  subtitle?: string; // channel name or season x episode
  posterOrLogo: string;
  streamUrl: string;
  timestamp: number;
  progressSeconds?: number;
  totalDurationSeconds?: number;
  itemData: Channel | Movie | Episode;
}
