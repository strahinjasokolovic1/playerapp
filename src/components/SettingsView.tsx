import React, { useState } from 'react';
import { Settings, ShieldCheck, Lock, Monitor, Cpu, Check, AlertCircle, LogOut } from 'lucide-react';
import { AppSettings, AspectRatioOption } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onClearCache: () => void;
  onLogout?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onUpdateSettings, onClearCache, onLogout }) => {
  const [pinInput, setPinInput] = useState(settings.parentalPin);
  const [pinSuccess, setPinSuccess] = useState('');

  const handleSavePin = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({ parentalPin: pinInput });
    setPinSuccess('Parental PIN updated successfully!');
    setTimeout(() => setPinSuccess(''), 3000);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-6">
      {/* Header */}
      <div className="flex items-center justify-between bg-white/5 border border-white/10 p-5 rounded-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-blue-400">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">Application Preferences</h2>
            <p className="text-xs text-gray-400 mt-0.5">Stream decoding, aspect ratios, and parental security controls</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-5 max-w-3xl pr-1 scrollbar-thin scrollbar-thumb-white/10">
        {/* Stream Proxy Settings */}
        <div className="bg-[#1a1c2a] border border-white/5 rounded-2xl p-5 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Cpu className="w-5 h-5 text-blue-400" />
              <div>
                <h3 className="font-bold text-white text-sm">Server Stream Proxying</h3>
                <p className="text-xs text-gray-400">Proxies stream requests through backend server to bypass CORS & IPTV header checks</p>
              </div>
            </div>
            <button
              onClick={() => onUpdateSettings({ useServerProxy: !settings.useServerProxy })}
              className={`w-12 h-6 rounded-full transition p-1 flex items-center ${
                settings.useServerProxy ? 'bg-blue-600 justify-end' : 'bg-white/10 justify-start'
              }`}
            >
              <div className="w-4 h-4 bg-white rounded-full shadow" />
            </button>
          </div>
        </div>

        {/* Default Aspect Ratio */}
        <div className="bg-[#1a1c2a] border border-white/5 rounded-2xl p-5 space-y-3 shadow-xl">
          <div className="flex items-center gap-3">
            <Monitor className="w-5 h-5 text-blue-400" />
            <div>
              <h3 className="font-bold text-white text-sm">Default Player Aspect Ratio</h3>
              <p className="text-xs text-gray-400">Initial screen scaling format for video player</p>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 pt-2">
            {(['auto', '16:9', '4:3', 'fill', 'zoom'] as AspectRatioOption[]).map((ar) => (
              <button
                key={ar}
                onClick={() => onUpdateSettings({ defaultAspectRatio: ar })}
                className={`py-2 rounded-2xl text-xs font-mono font-bold transition border ${
                  settings.defaultAspectRatio === ar
                    ? 'bg-blue-600 border-blue-500 text-white shadow-md'
                    : 'bg-white/5 border-white/10 text-gray-400 hover:text-white'
                }`}
              >
                {ar.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Parental Control PIN */}
        <div className="bg-[#1a1c2a] border border-white/5 rounded-2xl p-5 space-y-3 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-amber-400" />
              <div>
                <h3 className="font-bold text-white text-sm">Parental Control Lock</h3>
                <p className="text-xs text-gray-400">Require PIN code to access restricted adult categories</p>
              </div>
            </div>

            <button
              onClick={() => onUpdateSettings({ parentalEnabled: !settings.parentalEnabled })}
              className={`w-12 h-6 rounded-full transition p-1 flex items-center ${
                settings.parentalEnabled ? 'bg-amber-500 justify-end' : 'bg-white/10 justify-start'
              }`}
            >
              <div className="w-4 h-4 bg-white rounded-full shadow" />
            </button>
          </div>

          {settings.parentalEnabled && (
            <form onSubmit={handleSavePin} className="pt-3 border-t border-white/5 flex items-center gap-3">
              <input
                type="password"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="4-Digit PIN"
                className="w-32 bg-white/5 border border-white/10 rounded-full px-3 py-2 text-center text-sm font-mono text-white outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-full shadow-md transition"
              >
                Save PIN
              </button>
              {pinSuccess && <span className="text-xs text-emerald-400 font-bold">{pinSuccess}</span>}
            </form>
          )}
        </div>

        {/* Log Out Session */}
        {onLogout && (
          <div className="bg-[#1a1c2a] border border-rose-500/20 rounded-2xl p-5 flex items-center justify-between shadow-xl">
            <div>
              <h3 className="font-bold text-white text-sm flex items-center gap-2">
                <LogOut className="w-4 h-4 text-rose-400" />
                Odjavi se sa profila / Log Out
              </h3>
              <p className="text-xs text-gray-400">Odjavljuje trenutnog korisnika i vraća na glavni ekran za prijavu i QR kod</p>
            </div>
            <button
              onClick={onLogout}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs rounded-xl shadow-lg transition"
            >
              Odjavi se
            </button>
          </div>
        )}

        {/* Clear Storage */}
        <div className="bg-[#1a1c2a] border border-white/5 rounded-2xl p-5 flex items-center justify-between shadow-xl">
          <div>
            <h3 className="font-bold text-white text-sm">Reset App Storage & Cache</h3>
            <p className="text-xs text-gray-400">Clears locally saved playlists, preferences, and watch history</p>
          </div>
          <button
            onClick={onClearCache}
            className="px-4 py-2 bg-rose-600/20 hover:bg-rose-600 border border-rose-500/40 hover:border-rose-500 text-rose-400 hover:text-white font-medium text-xs rounded-full transition"
          >
            Reset All Settings
          </button>
        </div>
      </div>
    </div>
  );
};
