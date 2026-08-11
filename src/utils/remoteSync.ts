import { UserProfile, ContentTab } from '../types';

export interface RemoteCommand {
  type:
    | 'PAIR_REQUEST'
    | 'LOGIN_SUCCESS'
    | 'NAVIGATE_TAB'
    | 'DPAD_KEY'
    | 'CHANNEL_CHANGE'
    | 'VOLUME_CHANGE'
    | 'PLAYER_CONTROL'
    | 'LOGOUT'
    | 'TV_STATE_UPDATE';
  sessionId: string;
  payload?: any;
  timestamp: number;
}

export interface TvStatePayload {
  userProfile: UserProfile | null;
  activeTab: ContentTab;
  playingItemTitle?: string;
  isPlaying?: boolean;
}

const BROADCAST_CHANNEL_NAME = 'dino_iptv_remote_sync';

export class RemoteSync {
  private channel: BroadcastChannel | null = null;
  private sessionId: string;
  private listener: ((cmd: RemoteCommand) => void) | null = null;

  constructor(sessionId: string) {
    this.sessionId = sessionId;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      } catch (e) {
        console.warn('BroadcastChannel not supported', e);
      }
    }

    // Storage event fallback for cross-origin or cross-window
    window.addEventListener('storage', this.handleStorageEvent);
  }

  private handleStorageEvent = (e: StorageEvent) => {
    if (e.key === `dino_remote_cmd_${this.sessionId}` && e.newValue) {
      try {
        const cmd: RemoteCommand = JSON.parse(e.newValue);
        if (cmd && cmd.sessionId === this.sessionId && this.listener) {
          this.listener(cmd);
        }
      } catch (err) {}
    }
  };

  public onCommand(callback: (cmd: RemoteCommand) => void) {
    this.listener = callback;

    if (this.channel) {
      this.channel.onmessage = (event) => {
        const cmd: RemoteCommand = event.data;
        if (cmd && cmd.sessionId === this.sessionId && this.listener) {
          this.listener(cmd);
        }
      };
    }
  }

  public sendCommand(type: RemoteCommand['type'], payload?: any) {
    const cmd: RemoteCommand = {
      type,
      sessionId: this.sessionId,
      payload,
      timestamp: Date.now(),
    };

    // 1. Send via BroadcastChannel
    if (this.channel) {
      try {
        this.channel.postMessage(cmd);
      } catch (e) {}
    }

    // 2. Send via localStorage for listeners in other tabs
    try {
      localStorage.setItem(`dino_remote_cmd_${this.sessionId}`, JSON.stringify(cmd));
    } catch (e) {}
  }

  public destroy() {
    window.removeEventListener('storage', this.handleStorageEvent);
    if (this.channel) {
      this.channel.close();
    }
  }
}
