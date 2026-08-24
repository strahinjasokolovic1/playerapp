import React, { useState, useEffect, useRef } from 'react';
import {
  Tv,
  Mail,
  Lock,
  Server,
  ShieldCheck,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Film,
  Clapperboard,
  Calendar,
  Star,
  RotateCcw,
  Search,
  Smartphone,
  Wifi,
  Sparkles,
  AlertCircle,
  Power,
  X,
  Maximize2,
  MessageSquareText,
  Home,
} from 'lucide-react';
import { UserProfile, XtreamCredentials, ContentTab } from '../types';
import { XtreamClient } from '../utils/xtreamClient';
import { RemoteSync, type RemoteSubtitleOption } from '../utils/remoteSync';
import {
  isSupabaseConfigured,
  mapSupabaseAuthError,
  supabase,
  upsertSupabaseProfile,
  withAuthTimeout,
} from '../lib/supabase';

interface MobileRemoteViewProps {
  sessionId: string;
}

interface SearchHit {
  kind: 'live' | 'movie' | 'series';
  id: string;
  name: string;
  meta?: string;
}

export const MobileRemoteView: React.FC<MobileRemoteViewProps> = ({ sessionId }) => {
  const [remoteSync] = useState(() => new RemoteSync(sessionId));

  const [user, setUser] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('ibo_pro_user_v1');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return null;
  });

  const [loginMode, setLoginMode] = useState<'email' | 'xtream'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState('http://dinoiptv.ws:8080');
  const [username, setUsername] = useState('dino_user');
  const [xtreamPassword, setXtreamPassword] = useState('dino123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tvTab, setTvTab] = useState<ContentTab>('live');
  const [playingTitle, setPlayingTitle] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackKind, setPlaybackKind] = useState<'live' | 'movie' | 'episode' | null>(null);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(false);
  const [subtitleTracks, setSubtitleTracks] = useState<RemoteSubtitleOption[]>([]);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState('off');
  const [subtitleInspecting, setSubtitleInspecting] = useState(false);
  const [activeFeedback, setActiveFeedback] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchHit[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    remoteSync.onCommand((cmd) => {
      if (cmd.type === 'TV_STATE_UPDATE' && cmd.payload) {
        if (cmd.payload.activeTab) setTvTab(cmd.payload.activeTab);
        setPlayingTitle(cmd.payload.playingItemTitle || null);
        setIsPlaying(!!cmd.payload.isPlaying);
        setPlaybackKind(cmd.payload.playbackKind || null);
        setSubtitlesEnabled(!!cmd.payload.subtitlesEnabled);
        setSubtitleTracks(Array.isArray(cmd.payload.subtitleTracks) ? cmd.payload.subtitleTracks : []);
        setSelectedSubtitleId(cmd.payload.selectedSubtitleId || 'off');
        setSubtitleInspecting(!!cmd.payload.subtitleInspecting);
      }
      if (cmd.type === 'SEARCH_RESULTS' && Array.isArray(cmd.payload?.results)) {
        setSearchResults(cmd.payload.results as SearchHit[]);
        setSearchLoading(false);
      }
    });

    remoteSync.sendCommand('PAIR_REQUEST');
  }, [remoteSync]);

  const triggerVibrate = () => {
    if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
      try {
        window.navigator.vibrate(40);
      } catch (e) {}
    }
  };

  const showHapticFeedback = (label: string) => {
    triggerVibrate();
    setActiveFeedback(label);
    setTimeout(() => setActiveFeedback(null), 800);
  };

  const handlePerformLogin = (userProfile: UserProfile) => {
    setUser(userProfile);
    localStorage.setItem('ibo_pro_user_v1', JSON.stringify(userProfile));
    remoteSync.sendCommand('LOGIN_SUCCESS', userProfile);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Enter an email and password.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured for email login.');
      return;
    }

    setLoading(true);
    try {
      const normalizedEmail = email.trim();
      const { data, error: signInError } = await withAuthTimeout(
        supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        })
      );

      if (signInError || !data.user || !data.session) {
        setError(mapSupabaseAuthError(signInError));
        return;
      }

      void upsertSupabaseProfile(data.user);

      handlePerformLogin({
        uid: data.user.id,
        email: data.user.email || normalizedEmail,
        name: data.user.user_metadata?.name || normalizedEmail.split('@')[0],
        token: data.session.access_token,
        authProvider: 'supabase',
      });
    } catch (err: any) {
      setError(err.message || 'Supabase login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailRegister = async () => {
    setError(null);

    if (!email || !password) {
      setError('Enter an email and password.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (!isSupabaseConfigured || !supabase) {
      setError('Supabase is not configured for email login.');
      return;
    }

    setLoading(true);
    try {
      const normalizedEmail = email.trim();
      const resolvedName = normalizedEmail.split('@')[0];
      const { data, error: signUpError } = await withAuthTimeout(
        supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: { data: { name: resolvedName } },
        })
      );

      if (signUpError) {
        setError(mapSupabaseAuthError(signUpError));
        return;
      }

      if (!data.session || !data.user) {
        setError('Account created. Confirm your email if required, then log in.');
        return;
      }

      void upsertSupabaseProfile(data.user);
      handlePerformLogin({
        uid: data.user.id,
        email: data.user.email || normalizedEmail,
        name: data.user.user_metadata?.name || resolvedName,
        token: data.session.access_token,
        authProvider: 'supabase',
      });
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleXtreamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!serverUrl || !username || !xtreamPassword) {
      setError('Fill in the Xtream credentials.');
      return;
    }

    setLoading(true);
    try {
      const creds: XtreamCredentials = {
        serverUrl: serverUrl.trim(),
        username: username.trim(),
        password: xtreamPassword.trim(),
      };
      const client = new XtreamClient(creds);
      const res = await client.authenticate();
      setLoading(false);
      if (res.success) {
        const profile: UserProfile = {
          email: `${username}@xtream.server`,
          name: res.userInfo?.username || username,
          token: `token_mobile_xtream_${Date.now()}`,
          authProvider: 'xtream',
          xtreamCreds: creds,
        };
        handlePerformLogin(profile);
      } else {
        setError(res.error || 'Xtream login failed.');
      }
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Connection error.');
    }
  };

  const handleLogout = () => {
    if (supabase) {
      void supabase.auth.signOut();
    }
    setUser(null);
    localStorage.removeItem('ibo_pro_user_v1');
    remoteSync.sendCommand('LOGOUT');
  };

  const sendDpad = (key: string) => {
    showHapticFeedback(key.toUpperCase());
    remoteSync.sendCommand('DPAD_KEY', { key });
  };

  const sendNav = (tab: ContentTab) => {
    showHapticFeedback(`TAB: ${tab.toUpperCase()}`);
    setTvTab(tab);
    remoteSync.sendCommand('NAVIGATE_TAB', { tab });
  };

  const sendChannel = (action: 'NEXT' | 'PREV') => {
    showHapticFeedback(action === 'NEXT' ? 'KANAL +' : 'KANAL -');
    remoteSync.sendCommand('CHANNEL_CHANGE', { action });
  };

  const sendVolume = (action: 'UP' | 'DOWN' | 'MUTE') => {
    showHapticFeedback(`TON ${action}`);
    remoteSync.sendCommand('VOLUME_CHANGE', { action });
  };

  const sendPlayerControl = (
    action: 'TOGGLE_PLAY' | 'TOGGLE_FULLSCREEN' | 'CLOSE' | 'SEEK_FORWARD' | 'SEEK_BACK' | 'SET_SUBTITLE',
    extra?: Record<string, string>
  ) => {
    showHapticFeedback(
      action === 'SET_SUBTITLE' ? extra?.subtitleId || 'OFF' : action === 'TOGGLE_FULLSCREEN' ? 'F11 ON TV' : action
    );
    remoteSync.sendCommand('PLAYER_CONTROL', { action, ...extra });
  };

  const selectSubtitle = (subtitleId: string) => {
    setSelectedSubtitleId(subtitleId);
    sendPlayerControl('SET_SUBTITLE', { subtitleId });
  };

  useEffect(() => {
    if (!searchOpen) return;
    window.setTimeout(() => searchInputRef.current?.focus(), 50);
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const query = searchQuery.trim();
    if (query.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      remoteSync.sendCommand('SEARCH_QUERY', { query });
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchOpen, searchQuery, remoteSync]);

  const openPhoneSearch = () => {
    showHapticFeedback('SEARCH');
    setSearchOpen(true);
    setSearchQuery('');
    setSearchResults([]);
  };

  const playSearchHit = (hit: SearchHit) => {
    showHapticFeedback(hit.name);
    remoteSync.sendCommand('PLAY_SEARCH_ITEM', hit);
    setSearchOpen(false);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#07080e] text-gray-100 flex flex-col justify-center p-4">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[300px] h-[300px] bg-blue-600/20 blur-[90px] rounded-full pointer-events-none" />

        <div className="relative w-full max-w-sm mx-auto bg-[#121422] border border-white/10 rounded-3xl p-6 shadow-2xl backdrop-blur-xl">
          <div className="flex flex-col items-center text-center mb-5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 p-0.5 shadow-xl shadow-blue-500/20 mb-2 flex items-center justify-center">
              <div className="w-full h-full bg-[#0d0e17] rounded-[14px] flex items-center justify-center">
                <Smartphone className="w-7 h-7 text-blue-400" />
              </div>
            </div>
            <h1 className="text-xl font-black text-white flex items-center gap-2">
              <span>Dino Remote</span>
              <span className="text-[10px] font-mono uppercase bg-green-500/20 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Wifi className="w-2.5 h-2.5" /> TV Connected
              </span>
            </h1>
            <p className="text-xs text-gray-400 mt-1">Log in on your phone to unlock the TV app and remote controls.</p>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-black/40 rounded-xl border border-white/10 mb-4">
            <button
              onClick={() => {
                setLoginMode('email');
                setError(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                loginMode === 'email' ? 'bg-blue-600 text-white' : 'text-gray-400'
              }`}
            >
              Email
            </button>
            <button
              onClick={() => {
                setLoginMode('xtream');
                setError(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                loginMode === 'xtream' ? 'bg-blue-600 text-white' : 'text-gray-400'
              }`}
            >
              Xtream
            </button>
          </div>

          {error && (
            <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loginMode === 'email' ? (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1">Email</label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
                  <input
                    type="email"
                    required
                    placeholder="user@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-gray-500 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1">Password</label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
                  <input
                    type="password"
                    required
                    placeholder="********"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-gray-500 outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition disabled:opacity-50"
              >
                {loading ? 'Logging in...' : 'Log In and Unlock TV'}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleEmailRegister()}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white font-bold text-xs transition disabled:opacity-50"
              >
                Create account
              </button>
              <p className="text-[10px] text-gray-500 leading-relaxed">
                Firebase passwords are not transferred. Create a new account here if login fails.
              </p>
            </form>
          ) : (
            <form onSubmit={handleXtreamSubmit} className="space-y-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-gray-300 mb-0.5">Server URL</label>
                <input
                  type="url"
                  required
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-gray-300 mb-0.5">Username</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-gray-300 mb-0.5">Password</label>
                <input
                  type="password"
                  required
                  value={xtreamPassword}
                  onChange={(e) => setXtreamPassword(e.target.value)}
                  className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg transition"
              >
                {loading ? 'Checking...' : 'Connect Xtream to TV'}
              </button>
            </form>
          )}

          <div className="mt-4 pt-3 border-t border-white/10 text-center">
            <button
              onClick={() =>
                handlePerformLogin({
                  email: 'dino.user@dinoiptv.ws',
                  name: 'Dino VIP User',
                  token: `token_demo_${Date.now()}`,
                  authProvider: 'demo',
                })
              }
              className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-amber-400 flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" /> Demo VIP Login
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#07080e] text-white flex flex-col justify-between p-4 max-w-md mx-auto select-none touch-manipulation">
      <div className="bg-[#121422] border border-white/10 rounded-2xl p-3 shadow-xl mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center shrink-0">
            <Tv className="w-5 h-5 text-blue-400" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse shrink-0" />
              <h2 className="text-xs font-black truncate">{user.name}</h2>
            </div>
            <p className="text-[10px] text-gray-400 truncate">
              {playingTitle ? `Now playing: ${playingTitle}` : `Tab: ${tvTab.toUpperCase()}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => sendPlayerControl('TOGGLE_FULLSCREEN')}
            className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20 transition"
            title="TV fullscreen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleLogout}
            className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition"
            title="Log out"
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="h-6 flex items-center justify-center">
        {activeFeedback ? (
          <span className="px-3 py-1 rounded-full bg-blue-600/80 border border-blue-400/50 text-[10px] font-mono font-bold text-white tracking-widest animate-bounce">
            {activeFeedback}
          </span>
        ) : (
          <span className="text-[10px] text-gray-500 font-mono">Connected to Smart TV</span>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-center my-2 space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <button
            onClick={() => sendDpad('Back')}
            className="py-3 rounded-2xl bg-[#181a2e] border border-white/10 active:bg-blue-600 active:scale-95 text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
          >
            <RotateCcw className="w-4 h-4 text-amber-400" /> BACK
          </button>
          <button
            onClick={() => {
              showHapticFeedback('HOME');
              remoteSync.sendCommand('GO_HOME');
            }}
            className="py-3 rounded-2xl bg-[#181a2e] border border-white/10 active:bg-blue-600 active:scale-95 text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
          >
            <Home className="w-4 h-4 text-emerald-400" /> HOME
          </button>
          <button
            onClick={openPhoneSearch}
            className="py-3 rounded-2xl bg-[#181a2e] border border-white/10 active:bg-blue-600 active:scale-95 text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
          >
            <Search className="w-4 h-4 text-blue-400" /> SEARCH
          </button>
        </div>

        <div className="relative w-60 h-60 mx-auto rounded-full bg-[#121422] border-2 border-white/10 shadow-2xl p-2 flex items-center justify-center my-2">
          <button
            onClick={() => sendDpad('Up')}
            className="absolute top-2 left-1/2 -translate-x-1/2 w-16 h-16 rounded-t-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronUp className="w-8 h-8" />
          </button>
          <button
            onClick={() => sendDpad('Down')}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 w-16 h-16 rounded-b-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronDown className="w-8 h-8" />
          </button>
          <button
            onClick={() => sendDpad('Left')}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-16 h-16 rounded-l-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronLeft className="w-8 h-8" />
          </button>
          <button
            onClick={() => sendDpad('Right')}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-16 h-16 rounded-r-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronRight className="w-8 h-8" />
          </button>
          <button
            onClick={() => sendDpad('Enter')}
            className="w-20 h-20 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-blue-600/30 active:scale-90 transition border border-white/20"
          >
            OK
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-[#121422] border border-white/10 rounded-2xl p-2.5 flex flex-col items-center justify-between space-y-2 shadow-lg">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">CHANNELS</span>
            <button
              onClick={() => sendChannel('NEXT')}
              className="w-full py-3 rounded-xl bg-blue-600/20 border border-blue-500/30 active:bg-blue-600 text-blue-300 active:text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <ChevronUp className="w-5 h-5" /> CH +
            </button>
            <button
              onClick={() => sendChannel('PREV')}
              className="w-full py-3 rounded-xl bg-blue-600/20 border border-blue-500/30 active:bg-blue-600 text-blue-300 active:text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <ChevronDown className="w-5 h-5" /> CH -
            </button>
          </div>

          <div className="bg-[#121422] border border-white/10 rounded-2xl p-2.5 flex flex-col items-center justify-between space-y-2 shadow-lg">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">VOLUME</span>
            <button
              onClick={() => sendVolume('UP')}
              className="w-full py-3 rounded-xl bg-indigo-600/20 border border-indigo-500/30 active:bg-indigo-600 text-indigo-300 active:text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <Volume2 className="w-4 h-4" /> VOL +
            </button>
            <button
              onClick={() => sendVolume('DOWN')}
              className="w-full py-3 rounded-xl bg-indigo-600/20 border border-indigo-500/30 active:bg-indigo-600 text-indigo-300 active:text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <VolumeX className="w-4 h-4" /> VOL -
            </button>
          </div>
        </div>

        <div className={`rounded-2xl p-3 shadow-lg ${isPlaying ? 'bg-rose-950/40 border border-rose-500/40' : 'bg-[#121422] border border-white/10'}`}>
          {isPlaying && (
            <div className="mb-2 text-center text-[10px] font-bold uppercase tracking-widest text-rose-300">
              Stream active — Close stays focused on TV
            </div>
          )}
          <div className="flex items-center justify-around">
            <button
              onClick={() => sendPlayerControl('SEEK_BACK')}
              className="p-3 rounded-xl bg-white/5 active:bg-blue-600 text-blue-300 transition flex items-center justify-center"
              title="Seek back 10s"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <button
              onClick={() => sendPlayerControl('TOGGLE_PLAY')}
              className="p-3 rounded-xl bg-white/5 active:bg-blue-600 text-amber-400 transition flex items-center justify-center"
              title="Play / Pause"
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button
              onClick={() => sendPlayerControl('SEEK_FORWARD')}
              className="p-3 rounded-xl bg-white/5 active:bg-blue-600 text-blue-300 transition flex items-center justify-center"
              title="Seek forward 10s"
            >
              <RotateCcw className="w-5 h-5 scale-x-[-1]" />
            </button>
            <button
              onClick={() => sendPlayerControl('CLOSE')}
              className={`p-3 rounded-xl transition flex items-center justify-center font-bold ${
                isPlaying
                  ? 'bg-rose-600 text-white ring-4 ring-rose-300/50 scale-110'
                  : 'bg-white/5 active:bg-rose-600 text-rose-400'
              }`}
              title="Close Player"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        {isPlaying && subtitlesEnabled && playbackKind !== 'live' && (subtitleInspecting || subtitleTracks.length > 0) && (
          <div className="bg-[#121422] border border-white/10 rounded-2xl p-3 shadow-lg">
            <div className="flex items-center justify-center gap-1.5 mb-2 text-[10px] font-bold uppercase tracking-widest text-blue-300">
              <MessageSquareText className="w-3.5 h-3.5" />
              Subtitles
            </div>
            {subtitleInspecting && subtitleTracks.length === 0 ? (
              <p className="text-center text-[11px] text-gray-400">Looking for subtitles on TV...</p>
            ) : subtitleTracks.length === 0 ? (
              <p className="text-center text-[11px] text-gray-500">No subtitles for this title.</p>
            ) : (
              <div className="flex flex-wrap gap-2 justify-center">
                <button
                  onClick={() => selectSubtitle('off')}
                  className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition ${
                    selectedSubtitleId === 'off'
                      ? 'bg-blue-600 border-blue-400 text-white'
                      : 'bg-white/5 border-white/10 text-gray-300'
                  }`}
                >
                  Off
                </button>
                {subtitleTracks.map((track) => (
                  <button
                    key={track.id}
                    onClick={() => selectSubtitle(track.id)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border transition max-w-[140px] truncate ${
                      selectedSubtitleId === track.id
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-white/5 border-white/10 text-gray-300'
                    }`}
                  >
                    {track.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-[#121422] border border-white/10 rounded-2xl p-2 grid grid-cols-5 gap-1 text-center shadow-xl">
        <button
          onClick={() => sendNav('live')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'live' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Tv className="w-4 h-4" />
          <span className="text-[9px]">LIVE</span>
        </button>

        <button
          onClick={() => sendNav('movies')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'movies' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Film className="w-4 h-4" />
          <span className="text-[9px]">MOVIES</span>
        </button>

        <button
          onClick={() => sendNav('series')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'series' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Clapperboard className="w-4 h-4" />
          <span className="text-[9px]">SERIES</span>
        </button>

        <button
          onClick={() => sendNav('epg')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'epg' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span className="text-[9px]">EPG</span>
        </button>

        <button
          onClick={() => sendNav('favorites')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'favorites' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Star className="w-4 h-4" />
          <span className="text-[9px]">FAV</span>
        </button>
      </div>
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-[#07080e] flex flex-col p-4 max-w-md mx-auto">
          <div className="flex items-center gap-2 mb-3">
            <button
              onClick={() => setSearchOpen(false)}
              className="p-2 rounded-xl bg-white/5 border border-white/10 text-gray-300"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#121422] border border-blue-500/40">
              <Search className="w-4 h-4 text-blue-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                inputMode="search"
                autoFocus
                autoComplete="off"
                placeholder="Search live, movies, series..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-transparent text-white text-sm outline-none placeholder:text-gray-500"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto space-y-2">
            {searchQuery.trim().length < 2 ? (
              <p className="text-center text-xs text-gray-500 pt-10">Type at least 2 characters. Keyboard stays on the phone.</p>
            ) : searchLoading && searchResults.length === 0 ? (
              <p className="text-center text-xs text-gray-400 pt-10">Searching TV library...</p>
            ) : searchResults.length === 0 ? (
              <p className="text-center text-xs text-gray-400 pt-10">No matches for “{searchQuery.trim()}”.</p>
            ) : (
              searchResults.map((hit) => (
                <button
                  key={`${hit.kind}-${hit.id}`}
                  onClick={() => playSearchHit(hit)}
                  className="w-full text-left px-3 py-3 rounded-2xl bg-[#121422] border border-white/10 active:border-blue-500/60"
                >
                  <div className="text-[10px] uppercase tracking-widest text-blue-400 font-bold">{hit.kind}</div>
                  <div className="text-sm font-bold text-white truncate">{hit.name}</div>
                  {hit.meta ? <div className="text-[10px] text-gray-500 truncate">{hit.meta}</div> : null}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
