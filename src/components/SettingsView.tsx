import React, { useState } from 'react';
import { Settings, Lock, Monitor, Cpu, WifiOff } from 'lucide-react';
import { clearChannelHealthCache } from '../utils/channelHealth';
import { AppSettings, AspectRatioOption } from '../types';
import { isLocalDevApi } from '../lib/api';
import { Switch } from '@/components/ui/switch';
import { Card, CardHeader } from '@/components/ui/card';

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
      <div className="flex items-center justify-between border-b border-white/15 pb-4">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white tracking-tight">Settings</h2>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-5 max-w-3xl -m-1.5 p-1.5">
        {isLocalDevApi() && (
        <Card>
          <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Cpu className="w-5 h-5 text-white" />
              <div>
                <h3 className="font-semibold text-white text-sm">Server Stream Proxying</h3>
                <p className="text-xs text-white/60 mt-1">Local Express only. Live TV already uses the local stream proxy; this also proxies VOD files.</p>
              </div>
            </div>
            <Switch
              checked={settings.useServerProxy}
              onCheckedChange={(checked) => onUpdateSettings({ useServerProxy: checked })}
              aria-label="Enable server stream proxying"
            />
          </div>
          </CardHeader>
        </Card>
        )}

        {/* Offline channel filter */}
        <div className="border border-white/15 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <WifiOff className="w-5 h-5 text-white shrink-0" />
              <div>
                <h3 className="font-semibold text-white text-sm">Hide offline channels</h3>
                <p className="text-xs text-white/60 mt-1">
                  M3U playlists only. Channels whose stream does not respond are hidden; they are re-checked every few hours.
                </p>
              </div>
            </div>
            <Switch
              checked={settings.hideOfflineChannels !== false}
              onCheckedChange={(checked) => onUpdateSettings({ hideOfflineChannels: checked })}
              aria-label="Hide offline channels"
            />
          </div>
          <button
            type="button"
            onClick={clearChannelHealthCache}
            data-tv-primary="true"
            className="px-3.5 py-2 rounded-xl text-xs font-medium border border-white/20 text-white/80 hover:bg-white/10 transition"
          >
            Re-check all channels now
          </button>
        </div>

        {/* Default Aspect Ratio */}
        <div className="border border-white/15 rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-3">
            <Monitor className="w-5 h-5 text-white" />
            <div>
              <h3 className="font-semibold text-white text-sm">Default Player Aspect Ratio</h3>
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 pt-2">
            {(['auto', '16:9', '4:3', 'fill', 'zoom'] as AspectRatioOption[]).map((ar) => (
              <button
                key={ar}
                onClick={() => onUpdateSettings({ defaultAspectRatio: ar })}
                className={`py-2 rounded-2xl text-xs font-mono font-semibold transition border ${
                  settings.defaultAspectRatio === ar
                    ? 'bg-white/10 border-white text-white'
                    : 'bg-transparent border-white/20 text-white/60 hover:text-white'
                }`}
              >
                {ar.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Parental Control PIN */}
        <div className="border border-white/15 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Lock className="w-5 h-5 text-white" />
              <div>
                <h3 className="font-semibold text-white text-sm">Parental Control Lock</h3>
              </div>
            </div>

            <button
              onClick={() => onUpdateSettings({ parentalEnabled: !settings.parentalEnabled })}
              className={`w-12 h-6 rounded-full transition p-1 flex items-center ${
                settings.parentalEnabled ? 'bg-white justify-end' : 'bg-white/10 justify-start'
              }`}
            >
              <div className={`w-4 h-4 rounded-full ${settings.parentalEnabled ? 'bg-black' : 'bg-white'}`} />
            </button>
          </div>

          {settings.parentalEnabled && (
            <form onSubmit={handleSavePin} className="pt-3 border-t border-white/15 flex items-center gap-3">
              <input
                type="password"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="4-Digit PIN"
                className="w-32 bg-transparent border border-white/20 rounded-full px-3 py-2 text-center text-sm font-mono text-white outline-none focus:border-white"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-white hover:bg-white/85 text-black font-semibold text-xs rounded-xl transition"
              >
                Save PIN
              </button>
              {pinSuccess && <span className="text-xs text-white font-semibold">{pinSuccess}</span>}
            </form>
          )}
        </div>

        {/* Log Out Session */}
        {onLogout && (
          <div className="border border-white/15 rounded-2xl p-5 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-white text-sm flex items-center gap-2">
                Odjavi se
              </h3>
              <p className="text-xs text-white/60">Odjavljuje trenutnog korisnika i vraća na glavni ekran za prijavu i QR kod</p>
            </div>
            <button
              onClick={onLogout}
              className="px-4 py-2 bg-white hover:bg-white/85 text-black font-semibold text-xs rounded-xl transition"
            >
              Odjavi se
            </button>
          </div>
        )}

        {/* Clear Storage */}
        <div className="border border-white/15 rounded-2xl p-5 flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-white text-sm">Reset App Storage & Cache</h3>
            <p className="text-xs text-white/60">Clears locally saved playlists, preferences, and watch history</p>
          </div>
          <button
            onClick={onClearCache}
            className="px-4 py-2 bg-white/10 hover:bg-white hover:text-black border border-white/40 hover:border-white text-white font-medium text-xs rounded-xl transition"
          >
            Reset All Settings
          </button>
        </div>
      </div>
    </div>
  );
};
