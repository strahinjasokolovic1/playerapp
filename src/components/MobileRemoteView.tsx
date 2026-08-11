import React, { useState, useEffect } from 'react';
import {
  Tv,
  Mail,
  Lock,
  Server,
  LogIn,
  ShieldCheck,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Maximize2,
  List,
  Film,
  Clapperboard,
  Calendar,
  Star,
  RotateCcw,
  Search,
  LogOut,
  Smartphone,
  Wifi,
  Sparkles,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Power,
} from 'lucide-react';
import { UserProfile, XtreamCredentials, ContentTab } from '../types';
import { XtreamClient } from '../utils/xtreamClient';
import { RemoteSync } from '../utils/remoteSync';

interface MobileRemoteViewProps {
  sessionId: string;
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

  // Login Form States
  const [loginMode, setLoginMode] = useState<'email' | 'xtream'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState('http://dinoiptv.ws:8080');
  const [username, setUsername] = useState('dino_user');
  const [xtreamPassword, setXtreamPassword] = useState('dino123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // TV Feedback state
  const [tvTab, setTvTab] = useState<ContentTab>('live');
  const [playingTitle, setPlayingTitle] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeFeedback, setActiveFeedback] = useState<string | null>(null);

  useEffect(() => {
    remoteSync.onCommand((cmd) => {
      if (cmd.type === 'TV_STATE_UPDATE' && cmd.payload) {
        if (cmd.payload.activeTab) setTvTab(cmd.payload.activeTab);
        setPlayingTitle(cmd.payload.playingItemTitle || null);
        setIsPlaying(!!cmd.payload.isPlaying);
      }
    });

    // Send pair request to TV to get TV status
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

  // Perform Mobile Login & Sync with TV
  const handlePerformLogin = (userProfile: UserProfile) => {
    setUser(userProfile);
    localStorage.setItem('ibo_pro_user_v1', JSON.stringify(userProfile));
    // Send login success command to TV screen!
    remoteSync.sendCommand('LOGIN_SUCCESS', userProfile);
  };

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Unesite e-mail i šifru.');
      return;
    }
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      const profile: UserProfile = {
        email: email.trim(),
        name: email.split('@')[0],
        token: `token_mobile_${Date.now()}`,
      };
      handlePerformLogin(profile);
    }, 400);
  };

  const handleXtreamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverUrl || !username || !xtreamPassword) {
      setError('Popunite Xtream podatke.');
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
          xtreamCreds: creds,
        };
        handlePerformLogin(profile);
      } else {
        setError(res.error || 'Neuspešna Xtream prijava.');
      }
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Greška u povezivanju.');
    }
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('ibo_pro_user_v1');
    remoteSync.sendCommand('LOGOUT');
  };

  // Remote Commands Dispatcher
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

  const sendPlayerControl = (action: 'TOGGLE_PLAY' | 'TOGGLE_FULLSCREEN' | 'CLOSE') => {
    showHapticFeedback(action);
    remoteSync.sendCommand('PLAYER_CONTROL', { action });
  };

  // If user is not logged in on phone, show Mobile Login View first
  if (!user) {
    return (
      <div className="min-h-screen bg-[#07080e] text-gray-100 flex flex-col justify-center p-4">
        {/* Glow */}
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
                <Wifi className="w-2.5 h-2.5" /> TV Povezan
              </span>
            </h1>
            <p className="text-xs text-gray-400 mt-1">
              Prijavite se na telefonu da otključate TV ekran i pametni daljinski
            </p>
          </div>

          {/* Login Modes */}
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
              Email & Šifra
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
              Xtream Server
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
                <label className="block text-[11px] font-semibold text-gray-300 mb-1">E-mail adresa</label>
                <div className="relative flex items-center">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
                  <input
                    type="email"
                    required
                    placeholder="korisnik@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-gray-500 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-300 mb-1">Šifra / Password</label>
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-9 pr-3 py-2.5 text-xs text-white placeholder-gray-500 outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition"
              >
                {loading ? 'Prijavljivanje...' : 'Prijavi se i Otključaj TV'}
              </button>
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
                <label className="block text-[10px] font-semibold text-gray-300 mb-0.5">Korisničko ime</label>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-gray-300 mb-0.5">Šifra</label>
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
                {loading ? 'Provera...' : 'Poveži Xtream na TV'}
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
                })
              }
              className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-amber-400 flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" /> Ulaz kao VIP Profil (Demo)
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Mobile Touch Remote Controller Screen
  return (
    <div className="min-h-screen bg-[#07080e] text-white flex flex-col justify-between p-4 max-w-md mx-auto select-none touch-manipulation">
      {/* Top Header & Status */}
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
              {playingTitle ? `Aktivno: ${playingTitle}` : `Tab: ${tvTab.toUpperCase()}`}
            </p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="p-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 transition"
          title="Odjavi TV i Telefon"
        >
          <Power className="w-4 h-4" />
        </button>
      </div>

      {/* Touch Action Feedback Banner */}
      <div className="h-6 flex items-center justify-center">
        {activeFeedback ? (
          <span className="px-3 py-1 rounded-full bg-blue-600/80 border border-blue-400/50 text-[10px] font-mono font-bold text-white tracking-widest animate-bounce">
            {activeFeedback}
          </span>
        ) : (
          <span className="text-[10px] text-gray-500 font-mono">Povezano sa Smart TV • Daljinski spreman</span>
        )}
      </div>

      {/* Main Touch Controls Layout */}
      <div className="flex-1 flex flex-col justify-center my-2 space-y-4">
        {/* Quick Top Shortcuts: BACK, SEARCH, REFRESH */}
        <div className="grid grid-cols-3 gap-3">
          <button
            onClick={() => sendDpad('Back')}
            className="py-3 rounded-2xl bg-[#181a2e] border border-white/10 active:bg-blue-600 active:scale-95 text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
          >
            <RotateCcw className="w-4 h-4 text-amber-400" /> NAZAD
          </button>
          <button
            onClick={() => sendDpad('Enter')}
            className="py-3 rounded-2xl bg-[#181a2e] border border-white/10 active:bg-blue-600 active:scale-95 text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
          >
            <Circle className="w-3.5 h-3.5 text-blue-400 fill-blue-400" /> OK / POTVRDI
          </button>
          <button
            onClick={() => sendDpad('Search')}
            className="py-3 rounded-2xl bg-[#181a2e] border border-white/10 active:bg-blue-600 active:scale-95 text-gray-200 font-bold text-xs flex items-center justify-center gap-1.5 shadow-md"
          >
            <Search className="w-4 h-4 text-blue-400" /> PRETRAGA
          </button>
        </div>

        {/* Circular Touch DPAD Controller */}
        <div className="relative w-60 h-60 mx-auto rounded-full bg-[#121422] border-2 border-white/10 shadow-2xl p-2 flex items-center justify-center my-2">
          {/* UP */}
          <button
            onClick={() => sendDpad('Up')}
            className="absolute top-2 left-1/2 -translate-x-1/2 w-16 h-16 rounded-t-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronUp className="w-8 h-8" />
          </button>

          {/* DOWN */}
          <button
            onClick={() => sendDpad('Down')}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 w-16 h-16 rounded-b-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronDown className="w-8 h-8" />
          </button>

          {/* LEFT */}
          <button
            onClick={() => sendDpad('Left')}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-16 h-16 rounded-l-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronLeft className="w-8 h-8" />
          </button>

          {/* RIGHT */}
          <button
            onClick={() => sendDpad('Right')}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-16 h-16 rounded-r-full bg-white/5 active:bg-blue-600 active:scale-95 flex items-center justify-center text-blue-400 transition"
          >
            <ChevronRight className="w-8 h-8" />
          </button>

          {/* CENTER OK BUTTON */}
          <button
            onClick={() => sendDpad('Enter')}
            className="w-20 h-20 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-500 text-white font-black text-sm flex items-center justify-center shadow-lg shadow-blue-600/30 active:scale-90 transition border border-white/20"
          >
            OK
          </button>
        </div>

        {/* Channel ▲ / ▼ & Volume ▲ / ▼ Dual Columns */}
        <div className="grid grid-cols-2 gap-4">
          {/* Channel Control Column */}
          <div className="bg-[#121422] border border-white/10 rounded-2xl p-2.5 flex flex-col items-center justify-between space-y-2 shadow-lg">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">KANALI</span>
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

          {/* Volume Control Column */}
          <div className="bg-[#121422] border border-white/10 rounded-2xl p-2.5 flex flex-col items-center justify-between space-y-2 shadow-lg">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">JAČINA TONA</span>
            <button
              onClick={() => sendVolume('UP')}
              className="w-full py-3 rounded-xl bg-indigo-600/20 border border-indigo-500/30 active:bg-indigo-600 text-indigo-300 active:text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <Volume2 className="w-4 h-4" /> TON +
            </button>
            <button
              onClick={() => sendVolume('DOWN')}
              className="w-full py-3 rounded-xl bg-indigo-600/20 border border-indigo-500/30 active:bg-indigo-600 text-indigo-300 active:text-white font-bold text-xs flex items-center justify-center gap-1 transition"
            >
              <VolumeX className="w-4 h-4" /> TON -
            </button>
          </div>
        </div>

        {/* Media Playback Dock */}
        <div className="bg-[#121422] border border-white/10 rounded-2xl p-3 flex items-center justify-around shadow-lg">
          <button
            onClick={() => sendPlayerControl('TOGGLE_PLAY')}
            className="p-3 rounded-xl bg-white/5 active:bg-blue-600 text-amber-400 transition flex items-center justify-center"
            title="Play / Pause"
          >
            {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
          </button>
          <button
            onClick={() => sendPlayerControl('TOGGLE_FULLSCREEN')}
            className="p-3 rounded-xl bg-white/5 active:bg-blue-600 text-blue-400 transition flex items-center justify-center"
            title="Ceo Ekran"
          >
            <Maximize2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => sendPlayerControl('CLOSE')}
            className="p-3 rounded-xl bg-white/5 active:bg-rose-600 text-rose-400 transition flex items-center justify-center font-bold text-xs"
            title="Zatvori Plejer"
          >
            Zatvori Plejer
          </button>
        </div>
      </div>

      {/* Bottom Content Category Nav Dock */}
      <div className="bg-[#121422] border border-white/10 rounded-2xl p-2 grid grid-cols-5 gap-1 text-center shadow-xl">
        <button
          onClick={() => sendNav('live')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'live' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Tv className="w-4 h-4" />
          <span className="text-[9px]">UŽIVO</span>
        </button>

        <button
          onClick={() => sendNav('movies')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'movies' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Film className="w-4 h-4" />
          <span className="text-[9px]">FILMOVI</span>
        </button>

        <button
          onClick={() => sendNav('series')}
          className={`p-2 rounded-xl flex flex-col items-center gap-1 transition ${
            tvTab === 'series' ? 'bg-blue-600 text-white font-bold' : 'text-gray-400 hover:text-white'
          }`}
        >
          <Clapperboard className="w-4 h-4" />
          <span className="text-[9px]">SERIJE</span>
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
          <span className="text-[9px]">OMILJENI</span>
        </button>
      </div>
    </div>
  );
};
