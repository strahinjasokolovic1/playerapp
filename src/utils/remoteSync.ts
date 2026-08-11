import { UserProfile, ContentTab } from '../types';
import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from '../lib/firebase';

export interface RemoteCommand {
  id: string;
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

const sanitizeForFirestore = (value: any): any => {
  if (Array.isArray(value)) {
    return value.map(sanitizeForFirestore).filter((item) => item !== undefined);
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value)
      .map(([key, innerValue]) => [key, sanitizeForFirestore(innerValue)] as const)
      .filter(([, innerValue]) => innerValue !== undefined);

    return Object.fromEntries(entries);
  }

  return value === undefined ? null : value;
};

export class RemoteSync {
  private channel: BroadcastChannel | null = null;
  private sessionId: string;
  private listener: ((cmd: RemoteCommand) => void) | null = null;
  private instanceId: string;
  private processedCommandIds = new Set<string>();
  private firestoreUnsubscribe: Unsubscribe | null = null;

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

    // Storage event fallback for cross-origin or cross-window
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

  public onCommand(callback: (cmd: RemoteCommand) => void) {
    this.listener = callback;

    if (this.channel) {
      this.channel.onmessage = (event) => {
        const cmd: RemoteCommand = event.data;
        this.dispatchCommand(cmd);
      };
    }

    if (isFirebaseConfigured && firestoreDb) {
      const sessionDocRef = doc(collection(firestoreDb, 'remoteSessions'), this.sessionId);
      this.firestoreUnsubscribe = onSnapshot(
        sessionDocRef,
        (snapshot) => {
          const data = snapshot.data();
          const cmd = data?.lastCommand as RemoteCommand | undefined;
          if (!cmd || cmd.sessionId !== this.sessionId) return;
          this.dispatchCommand(cmd);

          const pendingLogin = data?.pendingLogin as
            | {
                commandId?: string;
                sessionId?: string;
                payload?: UserProfile;
                timestamp?: number;
              }
            | undefined;

          if (
            pendingLogin?.commandId &&
            pendingLogin.sessionId === this.sessionId &&
            pendingLogin.commandId !== data?.lastLoginAckId
          ) {
            this.dispatchCommand({
              id: pendingLogin.commandId,
              type: 'LOGIN_SUCCESS',
              sessionId: this.sessionId,
              payload: pendingLogin.payload,
              timestamp: pendingLogin.timestamp || Date.now(),
            });
          }
        },
        (error) => {
          console.warn('RemoteSync Firestore listener unavailable:', error);
        }
      );
    }
  }

  public sendCommand(type: RemoteCommand['type'], payload?: any) {
    const cmd: RemoteCommand = {
      id: `${this.instanceId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      sessionId: this.sessionId,
      payload: sanitizeForFirestore(payload),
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

    if (isFirebaseConfigured && firestoreDb) {
      const sessionDocRef = doc(collection(firestoreDb, 'remoteSessions'), this.sessionId);
      const firestorePayload: Record<string, any> = {
        sessionId: this.sessionId,
        updatedAt: serverTimestamp(),
        lastCommand: cmd,
      };

      if (type === 'LOGIN_SUCCESS') {
        firestorePayload.pendingLogin = {
          commandId: cmd.id,
          sessionId: this.sessionId,
          payload: sanitizeForFirestore(payload),
          timestamp: cmd.timestamp,
        };
      }

      if (type === 'LOGOUT') {
        firestorePayload.pendingLogin = deleteField();
        firestorePayload.lastLoginAckId = deleteField();
      }

      void setDoc(
        sessionDocRef,
        firestorePayload,
        { merge: true }
      );
    }
  }

  public acknowledgePendingLogin(commandId: string) {
    if (!commandId || !isFirebaseConfigured || !firestoreDb) return;

    const sessionDocRef = doc(collection(firestoreDb, 'remoteSessions'), this.sessionId);
    void setDoc(
      sessionDocRef,
      {
        sessionId: this.sessionId,
        updatedAt: serverTimestamp(),
        lastLoginAckId: commandId,
      },
      { merge: true }
    );
  }

  public destroy() {
    window.removeEventListener('storage', this.handleStorageEvent);
    if (this.firestoreUnsubscribe) {
      this.firestoreUnsubscribe();
      this.firestoreUnsubscribe = null;
    }
    if (this.channel) {
      this.channel.close();
    }
  }
}
