import React, { useState, useEffect } from 'react';
import {
  Tv,
  Mail,
  Lock,
  LogIn,
  UserPlus,
  Sparkles,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Server,
  ShieldCheck,
  QrCode,
  Smartphone,
  ExternalLink,
  Wifi,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { UserProfile, XtreamCredentials } from '../types';
import { XtreamClient } from '../utils/xtreamClient';
import { RemoteSync } from '../utils/remoteSync';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { firebaseAuth, isFirebaseConfigured, upsertFirebaseUserProfile } from '../lib/firebase';

interface LoginScreenProps {
  onLogin: (user: UserProfile) => void;
  sessionId: string;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, sessionId }) => {
  const [loginMode, setLoginMode] = useState<'email' | 'xtream'>('email');
  const [isSignUp, setIsSignUp] = useState(false);

  // Email form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  // Xtream Codes form state
  const [serverUrl, setServerUrl] = useState('http://dinoiptv.ws:8080');
  const [username, setUsername] = useState('dino_user');
  const [xtreamPassword, setXtreamPassword] = useState('dino123');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const buildFirebaseUserProfile = (uid: string, resolvedEmail: string, resolvedName: string): UserProfile => ({
    uid,
    email: resolvedEmail,
    name: resolvedName,
    token: `token_firebase_${Date.now()}`,
    authProvider: 'firebase',
  });

  // QR Mobile Remote Link
  const remoteUrl = `${window.location.origin}${window.location.pathname}?remote=${sessionId}`;

  // Remote Sync Listener for QR Code login from mobile phone
  useEffect(() => {
    const sync = new RemoteSync(sessionId);
    sync.onCommand((cmd) => {
      if (cmd.type === 'LOGIN_SUCCESS' && cmd.payload) {
        onLogin(cmd.payload);
      }
    });
    return () => sync.destroy();
  }, [sessionId, onLogin]);

  // 1. Email Login Handler
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email || !password) {
      setError('Molimo unesite e-mail i šifru.');
      return;
    }

    if (password.length < 4) {
      setError('Šifra mora imati najmanje 4 karaktera.');
      return;
    }

    if (!isFirebaseConfigured || !firebaseAuth) {
      setError('Firebase nije konfigurisan. Popunite VITE_FIREBASE_* promenljive pre email prijave.');
      return;
    }

    setLoading(true);

    try {
      const normalizedEmail = email.trim();
      const resolvedName = name.trim() || normalizedEmail.split('@')[0];
      const credential = isSignUp
        ? await createUserWithEmailAndPassword(firebaseAuth, normalizedEmail, password)
        : await signInWithEmailAndPassword(firebaseAuth, normalizedEmail, password);

      if (isSignUp && resolvedName) {
        await updateProfile(credential.user, { displayName: resolvedName });
      }

      await upsertFirebaseUserProfile(credential.user);

      onLogin(
        buildFirebaseUserProfile(
          credential.user.uid,
          credential.user.email || normalizedEmail,
          credential.user.displayName || resolvedName
        )
      );
    } catch (err: any) {
      setError(err.message || 'Neuspešna Firebase prijava.');
    } finally {
      setLoading(false);
    }
  };

  // 2. Xtream Server Direct Authenticate Login
  const handleXtreamSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!serverUrl || !username || !xtreamPassword) {
      setError('Popunite sva polja za Xtream Codes prijavu.');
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
      const authRes = await client.authenticate();

      if (authRes.success) {
        setLoading(false);
        const userProfile: UserProfile = {
          email: `${username}@xtream.server`,
          name: authRes.userInfo?.username || username,
          token: `token_xtream_${Date.now()}`,
          authProvider: 'xtream',
          xtreamCreds: creds,
        };
        onLogin(userProfile);
      } else {
        setLoading(false);
        setError(authRes.error || 'Neuspešna prijava na Xtream server.');
      }
    } catch (err: any) {
      setLoading(false);
      setError(err.message || 'Greška pri povezivanju sa serverom.');
    }
  };

  // 3. Demo Instant Login
  const handleDemoLogin = (demoEmail: string, demoName: string) => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      onLogin({
        email: demoEmail,
        name: demoName,
        token: `token_demo_${Date.now()}`,
        authProvider: 'demo',
      });
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07080e] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
      {/* Background Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[700px] h-[400px] bg-blue-600/15 blur-[140px] rounded-full pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[450px] h-[350px] bg-purple-600/10 blur-[110px] rounded-full pointer-events-none" />

      <div className="relative w-full max-w-4xl bg-[#121422] border border-white/10 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-xl flex flex-col md:flex-row items-stretch gap-8">
        {/* Left Column: Direct TV Login Forms */}
        <div className="flex-1 flex flex-col justify-between">
          <div>
            {/* App Header Logo */}
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 p-0.5 shadow-xl shadow-blue-500/20 flex items-center justify-center shrink-0">
                <div className="w-full h-full bg-[#0d0e17] rounded-[14px] flex items-center justify-center">
                  <Tv className="w-6 h-6 text-blue-400" />
                </div>
              </div>
              <div>
                <h1 className="text-xl font-black tracking-tight text-white flex items-center gap-2">
                  <span>Dino IPTV</span>
                  <span className="text-[10px] font-mono uppercase bg-blue-500/20 text-blue-400 border border-blue-500/30 px-2 py-0.5 rounded-full">
                    Smart TV
                  </span>
                </h1>
                <p className="text-xs text-gray-400 mt-0.5 font-medium">Prijavite se za pristup IPTV kanalu</p>
              </div>
            </div>

            {/* Mode Selector Tabs (Email vs Xtream Codes) */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-black/40 rounded-2xl border border-white/10 mb-5">
              <button
                type="button"
                onClick={() => {
                  setLoginMode('email');
                  setError(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  loginMode === 'email' ? 'bg-blue-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Email & Šifra</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMode('xtream');
                  setError(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                  loginMode === 'xtream' ? 'bg-blue-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'
                }`}
              >
                <Server className="w-3.5 h-3.5" />
                <span>Xtream Server</span>
              </button>
            </div>

            {/* Error Notification */}
            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Form 1: Email & Password */}
            {loginMode === 'email' && (
              <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                {isSignUp && (
                  <div>
                    <label className="block text-xs font-semibold text-gray-300 mb-1">Ime i prezime / Profil</label>
                    <input
                      type="text"
                      placeholder="Marko Marković"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-4 py-2.5 text-xs text-white placeholder-gray-500 outline-none transition focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">E-mail adresa</label>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                    <input
                      type="email"
                      required
                      placeholder="korisnik@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-gray-500 outline-none transition focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Šifra / Password</label>
                  <div className="relative flex items-center">
                    <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                    <input
                      type="password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white placeholder-gray-500 outline-none transition focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition focus:outline-none focus:ring-4 focus:ring-blue-400 disabled:opacity-50"
                >
                  {loading ? (
                    <span className="animate-pulse">Prijavljivanje...</span>
                  ) : isSignUp ? (
                    <>
                      <UserPlus className="w-4 h-4" /> Registruj se
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" /> Prijavi se
                    </>
                  )}
                </button>

                <div className="text-center pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsSignUp(!isSignUp);
                      setError(null);
                    }}
                    className="text-xs text-gray-400 hover:text-blue-400 transition underline underline-offset-4 focus:outline-none"
                  >
                    {isSignUp ? 'Već imate nalog? Prijavite se' : 'Nemate nalog? Registrujte se'}
                  </button>
                </div>
              </form>
            )}

            {/* Form 2: Xtream Codes Server Direct Login */}
            {loginMode === 'xtream' && (
              <form onSubmit={handleXtreamSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Server URL / Host</label>
                  <div className="relative flex items-center">
                    <Server className="w-4 h-4 text-gray-400 absolute left-3.5 pointer-events-none" />
                    <input
                      type="url"
                      required
                      placeholder="http://iptv-provider.com:8080"
                      value={serverUrl}
                      onChange={(e) => setServerUrl(e.target.value)}
                      className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl pl-10 pr-4 py-2 text-xs text-white font-mono placeholder-gray-500 outline-none transition focus:ring-2 focus:ring-blue-500/30"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Korisničko ime</label>
                  <input
                    type="text"
                    required
                    placeholder="korisnik"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-4 py-2 text-xs text-white font-mono placeholder-gray-500 outline-none transition focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">Šifra / Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={xtreamPassword}
                    onChange={(e) => setXtreamPassword(e.target.value)}
                    className="w-full bg-[#1a1c2e] border border-white/10 focus:border-blue-500 rounded-xl px-4 py-2 text-xs text-white font-mono placeholder-gray-500 outline-none transition focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/30 transition focus:outline-none focus:ring-4 focus:ring-blue-400 disabled:opacity-50"
                >
                  {loading ? (
                    <span className="animate-pulse">Provera Xtream servera...</span>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" /> Poveži se na Xtream Server
                    </>
                  )}
                </button>
              </form>
            )}
          </div>

          {/* Quick Demo Access */}
          <div className="mt-5 pt-4 border-t border-white/10">
            <button
              onClick={() => handleDemoLogin('dino.user@dinoiptv.ws', 'Dino VIP User')}
              className="w-full px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-gray-200 flex items-center justify-between transition focus:outline-none focus:ring-2 focus:ring-blue-400"
            >
              <div className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
                <span className="font-bold text-white text-xs">Dino VIP Profil (Brzi Ulaz)</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
            </button>
          </div>
        </div>

        {/* Right Column: QR Code Mobile Remote Pairing Card */}
        <div className="w-full md:w-80 bg-[#17192a] border border-white/10 rounded-2xl p-5 flex flex-col items-center justify-between text-center relative overflow-hidden shrink-0 shadow-xl">
          {/* Subtle Accent Badge */}
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-[11px] font-bold uppercase tracking-wider mb-3">
            <Smartphone className="w-3.5 h-3.5 text-blue-400" />
            <span>Telefon & Daljinski</span>
          </div>

          <h3 className="text-sm font-black text-white mb-1">Prijava Putem Telefona</h3>
          <p className="text-[11px] text-gray-400 mb-4 leading-relaxed">
            Skenirajte QR kod kamerom telefona za automatsku prijavu i virtuelni daljinski upravljač.
          </p>

          {/* Rendered QR Code */}
          <div className="p-3 bg-white rounded-2xl shadow-2xl border-4 border-blue-500/30 mb-3 group hover:scale-105 transition-transform cursor-pointer">
            <QRCodeSVG value={remoteUrl} size={150} level="H" bgColor="#ffffff" fgColor="#090a10" />
          </div>

          {/* Pairing Code Badge */}
          <div className="w-full bg-black/40 border border-white/10 rounded-xl p-2 mb-3">
            <div className="text-[10px] text-gray-400 font-mono uppercase">TV Kod Sesije</div>
            <div className="text-sm font-black font-mono text-blue-400 tracking-wider">{sessionId}</div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-green-400 font-medium mb-3">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-ping" />
            <span>Čeka se skeniranje telefonom...</span>
          </div>

          {/* Open Phone App in New Window Button (for Testing or Direct Use) */}
          <a
            href={remoteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-3 rounded-xl bg-blue-600/20 hover:bg-blue-600 border border-blue-500/40 text-blue-300 hover:text-white font-bold text-xs flex items-center justify-center gap-2 transition focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Otvori Daljinski na Telefonu</span>
          </a>
        </div>
      </div>
    </div>
  );
};
