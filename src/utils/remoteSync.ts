import type { RealtimeChannel } from '@supabase/supabase-js';
import { UserProfile, ContentTab } from '../types';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface RemoteCommand {
  id: string;
  type:
    | 'PAIR_REQUEST'
    | 'LOGIN_SUCCESS'
    | 'LOGOUT'
    | 'NAVIGATE_TAB'
    | 'DPAD_KEY'
    | 'CHANNEL_CHANGE'
    | 'VOLUME_CHANGE'
    | 'PLAYER_CONTROL'
    | 'TV_STATE_UPDATE'
    | 'SEARCH_QUERY'
    | 'SEARCH_RESULTS'
    | 'PLAY_SEARCH_ITEM'
    | 'GO_HOME'
    | 'SELECT_PLAYLIST'
    | 'SET_HIDE_OFFLINE';
  sessionId: string;
  payload?: any;
  timestamp: number;
}

export interface RemoteSubtitleOption {
  id: string;
  label: string;
}

/** Only what the phone needs to show: never send a playlist's credentials through the session row. */
export interface RemotePlaylistOption {
  id: string;
  name: string;
}

export interface TvStatePayload {
  userProfile: UserProfile | null;
  activeTab: ContentTab;
  playingItemTitle?: string;
  isPlaying?: boolean;
  playbackKind?: 'live' | 'movie' | 'episode' | null;
  subtitlesEnabled?: boolean;
  subtitleTracks?: RemoteSubtitleOption[];
  selectedSubtitleId?: string;
  subtitleInspecting?: boolean;
  playlists?: RemotePlaylistOption[];
  activePlaylistId?: string;
  hideOfflineChannels?: boolean;
}

const BROADCAST_CHANNEL_NAME = 'dino_iptv_remote_sync';

const sanitizePayload = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(sanitizePayload).filter((item) => item !== undefined);
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, innerValue]) => [key, sanitizePayload(innerValue)] as const)
      .filter(([, innerValue]) => innerValue !== undefined);

    return Object.fromEntries(entries);
  }

  return value === undefined ? null : value;
};

type RemoteSessionRow = {
  id: string;
  last_command?: RemoteCommand | null;
  pending_login?: {
    commandId?: string;
    sessionId?: string;
    payload?: UserProfile;
    timestamp?: number;
  } | null;
  last_login_ack_id?: string | null;
};

export class RemoteSync {
  private channel: BroadcastChannel | null = null;
  private sessionId: string;
  private listener: ((cmd: RemoteCommand) => void) | null = null;
  private instanceId: string;
  private processedCommandIds = new Set<string>();
  private realtimeChannel: RealtimeChannel | null = null;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
    this.instanceId = `remote-${Math.random().toString(36).slice(2, 10)}`;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      } catch (e) {
        console.warn('BroadcastChannel not supported', e);
      }
    }

    window.addEventListener('storage', this.handleStorageEvent);
  }

  private handleStorageEvent = (e: StorageEvent) => {
    if (e.key === `dino_remote_cmd_${this.sessionId}` && e.newValue) {
      try {
        const cmd: RemoteCommand = JSON.parse(e.newValue);
        this.dispatchCommand(cmd);
      } catch (err) {}
    }
  };

  private dispatchCommand(cmd: RemoteCommand) {
    if (!cmd || cmd.sessionId !== this.sessionId || !this.listener) return;
    if (this.processedCommandIds.has(cmd.id)) return;

    this.processedCommandIds.add(cmd.id);
    if (this.processedCommandIds.size > 100) {
      const oldest = this.processedCommandIds.values().next().value;
      if (oldest) {
        this.processedCommandIds.delete(oldest);
      }
    }

    this.listener(cmd);
  }

  private applySessionRow(data: RemoteSessionRow | null | undefined, options?: { ignoreLastCommand?: boolean }) {
    if (!data) return;

    const cmd = data.last_command;
    if (cmd && cmd.sessionId === this.sessionId) {
      if (options?.ignoreLastCommand) {
        this.processedCommandIds.add(cmd.id);
      } else {
        this.dispatchCommand(cmd);
      }
    }

    const pendingLogin = data.pending_login;
    if (
      pendingLogin?.commandId &&
      pendingLogin.sessionId === this.sessionId &&
      pendingLogin.commandId !== data.last_login_ack_id
    ) {
      this.dispatchCommand({
        id: pendingLogin.commandId,
        type: 'LOGIN_SUCCESS',
        sessionId: this.sessionId,
        payload: pendingLogin.payload,
        timestamp: pendingLogin.timestamp || Date.now(),
      });
    }
  }

  public onCommand(callback: (cmd: RemoteCommand) => void) {
    this.listener = callback;

    if (this.channel) {
      this.channel.onmessage = (event) => {
        const cmd: RemoteCommand = event.data;
        this.dispatchCommand(cmd);
      };
    }

    if (!isSupabaseConfigured || !supabase) return;

    void supabase
      .from('ibo_remote_sessions')
      .select('id, last_command, pending_login, last_login_ack_id')
      .eq('id', this.sessionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          console.warn('RemoteSync Supabase read unavailable:', error.message);
          return;
        }
        this.applySessionRow(data as RemoteSessionRow | null, { ignoreLastCommand: true });
      });

    if (this.realtimeChannel) return;

    const topic = `ibo-remote-${this.sessionId}-${this.instanceId}`;

    try {
      this.realtimeChannel = supabase
        .channel(topic)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'ibo_remote_sessions',
            filter: `id=eq.${this.sessionId}`,
          },
          (payload) => {
            this.applySessionRow((payload.new as RemoteSessionRow) || null);
          }
        )
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            console.warn('RemoteSync realtime status:', status);
          }
        });
    } catch (error) {
      console.warn('RemoteSync realtime subscribe failed:', error);
      this.realtimeChannel = null;
    }
  }

  public sendCommand(type: RemoteCommand['type'], payload?: any) {
    const cmd: RemoteCommand = {
      id: `${this.instanceId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      sessionId: this.sessionId,
      payload: sanitizePayload(payload),
      timestamp: Date.now(),
    };

    if (this.channel) {
      try {
        this.channel.postMessage(cmd);
      } catch (e) {}
    }

    try {
      localStorage.setItem(`dino_remote_cmd_${this.sessionId}`, JSON.stringify(cmd));
    } catch (e) {}

    if (!isSupabaseConfigured || !supabase) return;

    const row: Record<string, unknown> = {
      id: this.sessionId,
      updated_at: new Date().toISOString(),
      last_command: cmd,
    };

    if (type === 'LOGIN_SUCCESS') {
      row.pending_login = {
        commandId: cmd.id,
        sessionId: this.sessionId,
        payload: sanitizePayload(payload),
        timestamp: cmd.timestamp,
      };
    }

    if (type === 'LOGOUT') {
      row.pending_login = null;
      row.last_login_ack_id = null;
    }

    void supabase.from('ibo_remote_sessions').upsert(row, { onConflict: 'id' }).then(({ error }) => {
      if (error) {
        console.warn('RemoteSync Supabase write unavailable:', error.message);
      }
    });
  }

  public acknowledgePendingLogin(commandId: string) {
    if (!commandId || !isSupabaseConfigured || !supabase) return;

    void supabase
      .from('ibo_remote_sessions')
      .upsert(
        {
          id: this.sessionId,
          updated_at: new Date().toISOString(),
          last_login_ack_id: commandId,
        },
        { onConflict: 'id' }
      )
      .then(({ error }) => {
        if (error) {
          console.warn('RemoteSync login ack unavailable:', error.message);
        }
      });
  }

  public destroy() {
    window.removeEventListener('storage', this.handleStorageEvent);
    if (this.realtimeChannel && supabase) {
      void supabase.removeChannel(this.realtimeChannel);
      this.realtimeChannel = null;
    }
    if (this.channel) {
      this.channel.close();
    }
  }
}
