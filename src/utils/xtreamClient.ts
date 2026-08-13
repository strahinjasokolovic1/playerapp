import { XtreamCredentials, Channel, Movie, Series, Category, Season, Episode, SubtitleTrack } from '../types';
import { buildApiUrl } from '../lib/api';

export class XtreamClient {
  private credentials: XtreamCredentials;

  constructor(credentials: XtreamCredentials) {
    this.credentials = credentials;
  }

  private getBaseApiUrl(action?: string, extraParams: Record<string, string> = {}): string {
    const params = new URLSearchParams({
      serverUrl: this.credentials.serverUrl,
      username: this.credentials.username,
      password: this.credentials.password,
    });

    if (action) {
      params.append('action', action);
    }

    Object.entries(extraParams).forEach(([k, v]) => {
      params.append(k, v);
    });

    return buildApiUrl(`/api/xtream?${params.toString()}`);
  }

  private getCleanServerUrl(): string {
    return this.credentials.serverUrl.replace(/\/+$/, '');
  }

  private getAbsoluteUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';

    try {
      return new URL(trimmed, `${this.getCleanServerUrl()}/`).href;
    } catch {
      return trimmed;
    }
  }

  private detectSubtitleFormat(
    rawUrl?: string,
    explicitFormat?: string
  ): SubtitleTrack['format'] | undefined {
    const normalizedFormat = explicitFormat?.toLowerCase().trim();
    if (normalizedFormat === 'srt' || normalizedFormat === 'vtt' || normalizedFormat === 'webvtt') {
      return normalizedFormat === 'webvtt' ? 'vtt' : normalizedFormat;
    }

    const normalizedUrl = rawUrl?.toLowerCase() || '';
    if (normalizedUrl.includes('.srt')) return 'srt';
    if (normalizedUrl.includes('.vtt')) return 'vtt';
    return undefined;
  }

  private makeSubtitleLabel(language?: string, fallbackName?: string, url?: string): string {
    const lang = language?.trim();
    if (lang) return lang;

    const named = fallbackName?.trim();
    if (named) return named;

    const fileName = url?.split('/').pop()?.split('?')[0]?.trim();
    if (fileName) return fileName;

    return 'Subtitle';
  }

  private parseSubtitleCandidate(candidate: any, fallbackIndex: number): SubtitleTrack | null {
    if (!candidate) return null;

    if (typeof candidate === 'string') {
      const url = this.getAbsoluteUrl(candidate);
      const format = this.detectSubtitleFormat(url);
      if (!url || !format) return null;
      return {
        id: `subtitle-${fallbackIndex}-${format}`,
        label: this.makeSubtitleLabel(undefined, undefined, url),
        url,
        format,
      };
    }

    if (typeof candidate !== 'object') return null;

    const rawUrl =
      candidate.url ||
      candidate.file ||
      candidate.path ||
      candidate.src ||
      candidate.link ||
      candidate.subtitle_url ||
      candidate.subtitles_url;

    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;

    const url = this.getAbsoluteUrl(rawUrl);
    const language =
      candidate.language ||
      candidate.lang ||
      candidate.srclang ||
      candidate.locale ||
      candidate.code ||
      candidate.iso;
    const label = this.makeSubtitleLabel(
      typeof language === 'string' ? language : undefined,
      candidate.label || candidate.name || candidate.title,
      url
    );
    const format = this.detectSubtitleFormat(url, candidate.format || candidate.ext || candidate.type);

    if (!format) return null;

    return {
      id: String(candidate.id || candidate.subtitle_id || `subtitle-${fallbackIndex}`),
      label,
      url,
      language: typeof language === 'string' ? language : undefined,
      format,
      isDefault: Boolean(candidate.default || candidate.is_default),
    };
  }

  private extractSubtitleTracks(...sources: any[]): SubtitleTrack[] {
    const dedupe = new Map<string, SubtitleTrack>();
    let fallbackIndex = 0;

    const visit = (node: any) => {
      if (!node) return;

      const parsed = this.parseSubtitleCandidate(node, fallbackIndex++);
      if (parsed) {
        dedupe.set(parsed.url, parsed);
        return;
      }

      if (Array.isArray(node)) {
        node.forEach(visit);
        return;
      }

      if (typeof node !== 'object') return;

      Object.values(node).forEach((value) => {
        if (typeof value === 'string' || Array.isArray(value) || (value && typeof value === 'object')) {
          visit(value);
        }
      });

      const likelyNestedKeys = [
        'subtitles',
        'subtitle',
        'captions',
        'caption',
        'tracks',
        'closed_captions',
      ];

      likelyNestedKeys.forEach((key) => {
        if (key in node) {
          visit(node[key]);
        }
      });
    };

    sources.forEach(visit);
    return Array.from(dedupe.values());
  }

  private getDirectOrFallbackStreamUrl(
    directSource: string | undefined,
    fallbackPath: 'live' | 'movie' | 'series',
    streamId: string | number,
    extension: string
  ): string {
    if (directSource && typeof directSource === 'string' && directSource.trim().length > 0) {
      return directSource.trim();
    }

    const cleanServer = this.getCleanServerUrl();
    return `${cleanServer}/${fallbackPath}/${encodeURIComponent(this.credentials.username)}/${encodeURIComponent(
      this.credentials.password
    )}/${streamId}.${extension}`;
  }

  public async authenticate(): Promise<{
    success: boolean;
    userInfo?: any;
    serverInfo?: any;
    error?: string;
  }> {
    try {
      const res = await fetch(this.getBaseApiUrl());
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }
      const data = await res.json();
      if (data.user_info && data.user_info.auth === 1) {
        return {
          success: true,
          userInfo: data.user_info,
          serverInfo: data.server_info,
        };
      } else {
        return {
          success: false,
          error: data.user_info?.message || 'Authentication failed: Invalid credentials or expired account',
        };
      }
    } catch (err: any) {
      return {
        success: false,
        error: err.message || 'Connection error to Xtream server',
      };
    }
  }

  public async getLiveCategories(): Promise<Category[]> {
    try {
      const res = await fetch(this.getBaseApiUrl('get_live_categories'));
      const data = await res.json();
      if (Array.isArray(data)) {
        return [
          { id: 'all', name: 'All Live Channels', type: 'live', count: 0 },
          ...data.map((cat: any) => ({
            id: String(cat.category_id),
            name: cat.category_name,
            type: 'live' as const,
            count: 0,
          })),
        ];
      }
    } catch (e) {
      console.error('Failed to fetch live categories:', e);
    }
    return [{ id: 'all', name: 'All Live Channels', type: 'live', count: 0 }];
  }

  public async getLiveStreams(categoryId?: string): Promise<Channel[]> {
    try {
      const extra = categoryId && categoryId !== 'all' ? { category_id: categoryId } : {};
      const res = await fetch(this.getBaseApiUrl('get_live_streams', extra));
      const data = await res.json();
      if (Array.isArray(data)) {
        const cleanServer = this.getCleanServerUrl();
        return data.map((stream: any, index: number) => {
          const streamId = stream.stream_id;
          // Prefer the standard Xtream HLS manifest path for live TV.
          // Some providers expose direct_source values that behave differently across
          // residential vs datacenter IPs; the manifest path is the most consistent.
          const streamUrl = `${cleanServer}/live/${encodeURIComponent(
            this.credentials.username
          )}/${encodeURIComponent(this.credentials.password)}/${streamId}.m3u8`;

          return {
            id: `xtream-live-${streamId}`,
            num: stream.num || index + 1,
            name: stream.name,
            categoryId: String(stream.category_id),
            categoryName: 'Live TV',
            logo: stream.stream_icon || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=300&q=80',
            streamUrl,
            epgChannelId: stream.epg_channel_id,
          };
        });
      }
    } catch (e) {
      console.error('Failed to fetch live streams:', e);
    }
    return [];
  }

  public async getVodCategories(): Promise<Category[]> {
    try {
      const res = await fetch(this.getBaseApiUrl('get_vod_categories'));
      const data = await res.json();
      if (Array.isArray(data)) {
        return [
          { id: 'all-movies', name: 'All Movies', type: 'movie', count: 0 },
          ...data.map((cat: any) => ({
            id: String(cat.category_id),
            name: cat.category_name,
            type: 'movie' as const,
            count: 0,
          })),
        ];
      }
    } catch (e) {
      console.error('Failed to fetch VOD categories:', e);
    }
    return [{ id: 'all-movies', name: 'All Movies', type: 'movie', count: 0 }];
  }

  public async getVodStreams(categoryId?: string): Promise<Movie[]> {
    try {
      const extra = categoryId && categoryId !== 'all-movies' ? { category_id: categoryId } : {};
      const res = await fetch(this.getBaseApiUrl('get_vod_streams', extra));
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.map((vod: any) => {
          const streamId = vod.stream_id;
          const ext = vod.container_extension || 'mp4';
          const streamUrl = this.getDirectOrFallbackStreamUrl(vod.direct_source, 'movie', streamId, ext);

          return {
            id: `xtream-vod-${streamId}`,
            name: vod.name,
            categoryId: String(vod.category_id),
            categoryName: 'Movie',
            poster: vod.stream_icon || 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?w=600&q=80',
            backdrop: vod.backdrop_path?.[0] || vod.stream_icon || undefined,
            streamUrl,
            rating: vod.rating_5based || vod.rating_5rate || vod.rating || '8.0',
            year: vod.releasedate?.split?.('-')?.[0] || (vod.added ? new Date(vod.added * 1000).getFullYear().toString() : '2024'),
            addedAt: vod.added ? new Date(vod.added * 1000).toISOString() : undefined,
            plot: vod.plot || vod.description || '',
            director: vod.director || '',
            cast: vod.cast || '',
            genre: vod.genre || '',
          };
        });
      }
    } catch (e) {
      console.error('Failed to fetch VOD streams:', e);
    }
    return [];
  }

  public async getVodInfo(vodId: string): Promise<{ subtitles: SubtitleTrack[] }> {
    try {
      const rawId = vodId.replace('xtream-vod-', '');
      const res = await fetch(this.getBaseApiUrl('get_vod_info', { vod_id: rawId }));
      const data = await res.json();
      console.debug('Xtream VOD subtitle payload', {
        vodId: rawId,
        subtitles: data?.subtitles,
        subtitle: data?.subtitle,
        infoSubtitles: data?.info?.subtitles,
        infoSubtitle: data?.info?.subtitle,
        movieDataSubtitles: data?.movie_data?.subtitles,
        movieDataSubtitle: data?.movie_data?.subtitle,
        tracks: data?.tracks,
        infoTracks: data?.info?.tracks,
      });
      const subtitles = this.extractSubtitleTracks(
        data?.subtitles,
        data?.subtitle,
        data?.info?.subtitles,
        data?.info?.subtitle,
        data?.movie_data?.subtitles,
        data?.movie_data?.subtitle,
        data?.tracks,
        data?.info?.tracks
      );

      return { subtitles };
    } catch (e) {
      console.error('Failed to fetch VOD info:', e);
    }

    return { subtitles: [] };
  }

  public async getSeriesCategories(): Promise<Category[]> {
    try {
      const res = await fetch(this.getBaseApiUrl('get_series_categories'));
      const data = await res.json();
      if (Array.isArray(data)) {
        return [
          { id: 'all-series', name: 'All Series', type: 'series', count: 0 },
          ...data.map((cat: any) => ({
            id: String(cat.category_id),
            name: cat.category_name,
            type: 'series' as const,
            count: 0,
          })),
        ];
      }
    } catch (e) {
      console.error('Failed to fetch series categories:', e);
    }
    return [{ id: 'all-series', name: 'All Series', type: 'series', count: 0 }];
  }

  public async getSeriesList(categoryId?: string): Promise<Series[]> {
    try {
      const extra = categoryId && categoryId !== 'all-series' ? { category_id: categoryId } : {};
      const res = await fetch(this.getBaseApiUrl('get_series', extra));
      const data = await res.json();
      if (Array.isArray(data)) {
        return data.map((ser: any) => ({
          id: `xtream-series-${ser.series_id}`,
          name: ser.name,
          categoryId: String(ser.category_id),
          categoryName: 'Series',
          cover: ser.cover || 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=600&q=80',
          backdrop: ser.backdrop_path?.[0] || undefined,
          rating: ser.rating_5rate || ser.rating || '8.5',
          year: ser.releaseDate ? ser.releaseDate.split('-')[0] : '2024',
          plot: ser.plot || '',
          director: ser.director || '',
          cast: ser.cast || '',
          genre: ser.genre || '',
          seasons: [],
        }));
      }
    } catch (e) {
      console.error('Failed to fetch series list:', e);
    }
    return [];
  }

  public async getSeriesDetails(seriesId: string): Promise<Season[]> {
    try {
      const rawId = seriesId.replace('xtream-series-', '');
      const res = await fetch(this.getBaseApiUrl('get_series_info', { series_id: rawId }));
      const data = await res.json();

      if (data && data.episodes) {
        console.debug('Xtream series subtitle payload', {
          seriesId: rawId,
          episodes: data.episodes,
        });
        const seasonsMap = new Map<number, Episode[]>();

        Object.keys(data.episodes).forEach((seasonKey) => {
          const sNum = parseInt(seasonKey, 10) || 1;
          const epListRaw = data.episodes[seasonKey];
          if (Array.isArray(epListRaw)) {
            const episodes: Episode[] = epListRaw.map((ep: any) => {
              const ext = ep.container_extension || 'mp4';
              const streamUrl = this.getDirectOrFallbackStreamUrl(ep.direct_source, 'series', ep.id, ext);

              return {
                id: `ep-${ep.id}`,
                seriesId,
                seasonNum: sNum,
                episodeNum: parseInt(ep.episode_num, 10) || 1,
                title: ep.title || `Episode ${ep.episode_num}`,
                overview: ep.info?.plot || ep.overview || '',
                thumbnail: ep.info?.movie_image || ep.info?.cover_big,
                streamUrl,
                duration: ep.info?.duration ? `${ep.info.duration} min` : undefined,
                rating: ep.info?.rating,
                subtitles: this.extractSubtitleTracks(
                  ep?.subtitles,
                  ep?.subtitle,
                  ep?.info?.subtitles,
                  ep?.info?.subtitle,
                  ep?.info?.captions,
                  ep?.tracks
                ),
              };
            });
            seasonsMap.set(sNum, episodes);
          }
        });

        return Array.from(seasonsMap.entries()).map(([seasonNum, episodes]) => ({
          seasonNum,
          name: `Season ${seasonNum}`,
          episodeCount: episodes.length,
          episodes,
        }));
      }
    } catch (e) {
      console.error('Failed to fetch series details:', e);
    }
    return [];
  }
}
