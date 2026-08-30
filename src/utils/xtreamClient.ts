import { XtreamCredentials, Channel, Movie, Series, Category, Season, Episode, SubtitleTrack } from '../types';
import { buildApiUrl } from '../lib/api';
import { pickMediaTitle } from './mediaTitle';

export class XtreamClient {
  private credentials: XtreamCredentials;

  constructor(credentials: XtreamCredentials) {
    this.credentials = credentials;
  }

  private async requestXtream(action?: string, extraParams: Record<string, string> = {}): Promise<Response> {
    return fetch(buildApiUrl('/api/xtream'), {
      method: 'POST',
      // text/plain keeps this a CORS "simple" request so browsers skip OPTIONS preflight.
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({
        serverUrl: this.credentials.serverUrl,
        username: this.credentials.username,
        password: this.credentials.password,
        ...(action ? { action } : {}),
        ...extraParams,
      }),
    });
  }

  private async readXtreamJson(res: Response): Promise<any> {
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const message =
        data && typeof data === 'object' && 'error' in data
          ? String((data as { error: unknown }).error)
          : `Xtream proxy returned HTTP ${res.status}`;
      throw new Error(message);
    }
    return data;
  }

  private getCleanServerUrl(): string {
    return this.credentials.serverUrl.replace(/\/+$/, '');
  }

  private asXtreamArray(data: any): any[] {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.js)) return data.js;
    if (Array.isArray(data?.streams)) return data.streams;
    if (data && typeof data === 'object') {
      const values = Object.values(data);
      if (
        values.length > 0 &&
        values.every(
          (value) =>
            value &&
            typeof value === 'object' &&
            ('stream_id' in (value as object) ||
              'name' in (value as object) ||
              'title' in (value as object) ||
              'series_id' in (value as object))
        )
      ) {
        return values;
      }
    }
    return [];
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
      const res = await this.requestXtream();
      const data = await this.readXtreamJson(res);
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
      const res = await this.requestXtream('get_live_categories');
      const data = await this.readXtreamJson(res);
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
      const res = await this.requestXtream('get_live_streams', extra);
      const data = this.asXtreamArray(await this.readXtreamJson(res));
      const cleanServer = this.getCleanServerUrl();
      return data.map((stream: any, index: number) => {
        const streamId = stream.stream_id;
        const streamUrl = `${cleanServer}/live/${encodeURIComponent(
          this.credentials.username
        )}/${encodeURIComponent(this.credentials.password)}/${streamId}.m3u8`;

        return {
          id: `xtream-live-${streamId}`,
          num: stream.num || index + 1,
          name: pickMediaTitle(stream.name, stream.title, stream.stream_display_name, `Channel ${streamId || index + 1}`),
          categoryId: String(stream.category_id || ''),
          categoryName: 'Live TV',
          logo: stream.stream_icon || '',
          streamUrl,
          epgChannelId: stream.epg_channel_id,
        };
      });
    } catch (e) {
      console.error('Failed to fetch live streams:', e);
    }
    return [];
  }

  public async getVodCategories(): Promise<Category[]> {
    try {
      const res = await this.requestXtream('get_vod_categories');
      const data = await this.readXtreamJson(res);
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
      const res = await this.requestXtream('get_vod_streams', extra);
      const data = this.asXtreamArray(await this.readXtreamJson(res));
      return data.map((vod: any) => {
        const streamId = vod.stream_id;
        const ext = vod.container_extension || 'mp4';
        const streamUrl = this.getDirectOrFallbackStreamUrl(vod.direct_source, 'movie', streamId, ext);
        const name = pickMediaTitle(
          vod.name,
          vod.title,
          vod.stream_display_name,
          vod.title_orig,
          `Movie ${streamId}`
        );

        return {
          id: `xtream-vod-${streamId}`,
          name,
          categoryId: String(vod.category_id || ''),
          categoryName: 'Movie',
          poster: vod.stream_icon || vod.cover || '',
          backdrop: vod.backdrop_path?.[0] || vod.stream_icon || undefined,
          streamUrl,
          rating: vod.rating_5based || vod.rating_5rate || vod.rating || '',
          year:
            vod.releasedate?.split?.('-')?.[0] ||
            vod.releaseDate?.split?.('-')?.[0] ||
            (vod.added ? new Date(Number(vod.added) * 1000).getFullYear().toString() : ''),
          addedAt: vod.added ? new Date(Number(vod.added) * 1000).toISOString() : undefined,
          plot: pickMediaTitle(vod.plot, vod.description),
          director: vod.director || '',
          cast: vod.cast || '',
          genre: vod.genre || '',
        };
      });
    } catch (e) {
      console.error('Failed to fetch VOD streams:', e);
    }
    return [];
  }

  public async getVodInfo(vodId: string): Promise<{ subtitles: SubtitleTrack[] }> {
    try {
      const rawId = vodId.replace('xtream-vod-', '');
      const res = await this.requestXtream('get_vod_info', { vod_id: rawId });
      const data = await this.readXtreamJson(res);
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
      const res = await this.requestXtream('get_series_categories');
      const data = await this.readXtreamJson(res);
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
      const res = await this.requestXtream('get_series', extra);
      const data = this.asXtreamArray(await this.readXtreamJson(res));
      return data.map((ser: any) => ({
        id: `xtream-series-${ser.series_id}`,
        name: pickMediaTitle(ser.name, ser.title, `Series ${ser.series_id}`),
        categoryId: String(ser.category_id || ''),
        categoryName: 'Series',
        cover: ser.cover || ser.stream_icon || '',
        backdrop: ser.backdrop_path?.[0] || undefined,
        rating: ser.rating_5rate || ser.rating || '',
        year: ser.releaseDate?.split?.('-')?.[0] || ser.release_date?.split?.('-')?.[0] || '',
        plot: pickMediaTitle(ser.plot, ser.description),
        director: ser.director || '',
        cast: ser.cast || '',
        genre: ser.genre || '',
        seasons: [],
      }));
    } catch (e) {
      console.error('Failed to fetch series list:', e);
    }
    return [];
  }

  public async getSeriesDetails(seriesId: string): Promise<Season[]> {
    try {
      const rawId = seriesId.replace('xtream-series-', '');
      const res = await this.requestXtream('get_series_info', { series_id: rawId });
      const data = await this.readXtreamJson(res);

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
                title: pickMediaTitle(ep.title, ep.name, ep.info?.name, `Episode ${ep.episode_num}`),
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
