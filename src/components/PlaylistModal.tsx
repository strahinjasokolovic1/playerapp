import React, { useState, useEffect } from 'react';
import { X, Server, Link as LinkIcon, Upload, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { Playlist, XtreamCredentials } from '../types';
import { XtreamClient } from '../utils/xtreamClient';
import { parseM3uContent } from '../utils/m3uParser';
import { loadAndParseM3u } from '../utils/m3uLoader';
import { isBackKey } from '../utils/tizen';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

interface PlaylistModalProps {
  onClose: () => void;
  onAddPlaylist: (
    playlist: Playlist,
    channels: any[],
    movies: any[],
    series: any[],
    categories: { live: any[]; movie: any[]; series: any[] }
  ) => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({ onClose, onAddPlaylist }) => {
  const [activeTab, setActiveTab] = useState<'xtream' | 'm3u' | 'file'>('xtream');

  useEffect(() => {
    const handleTvBack = (e: KeyboardEvent) => {
      if (isBackKey(e)) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleTvBack);
    return () => window.removeEventListener('keydown', handleTvBack);
  }, [onClose]);

  // Xtream Form State
  const [xtreamName, setXtreamName] = useState('My Xtream Playlist');
  const [serverUrl, setServerUrl] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // M3U Form State
  const [m3uName, setM3uName] = useState('My M3U Playlist');
  const [m3uUrl, setM3uUrl] = useState('');

  // File Form State
  const [fileName, setFileName] = useState('Uploaded M3U Playlist');
  const [fileContent, setFileContent] = useState('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Submit Xtream Codes Playlist
  const handleConnectXtream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serverUrl || !username || !password) {
      setErrorMessage('Please fill in Server URL, Username, and Password.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const credentials: XtreamCredentials = { serverUrl, username, password };
      const client = new XtreamClient(credentials);

      const authRes = await client.authenticate();
      if (!authRes.success) {
        throw new Error(authRes.error || 'Invalid credentials or connection timeout');
      }

      setSuccessMessage('Successfully connected to Xtream server! Fetching channels & VOD...');

      // Fetch categories & items
      const liveCats = await client.getLiveCategories();
      const liveStreams = await client.getLiveStreams();

      const vodCats = await client.getVodCategories();
      const vodStreams = await client.getVodStreams();

      const seriesCats = await client.getSeriesCategories();
      const seriesList = await client.getSeriesList();

      const newPlaylist: Playlist = {
        id: `playlist-xtream-${Date.now()}`,
        name: xtreamName || 'Xtream IPTV',
        type: 'xtream',
        credentials,
        createdAt: Date.now(),
        lastUpdated: Date.now(),
        liveCount: liveStreams.length,
        movieCount: vodStreams.length,
        seriesCount: seriesList.length,
        expirationDate: authRes.userInfo?.exp_date ? new Date(authRes.userInfo.exp_date * 1000).toLocaleDateString() : 'Active',
        maxConnections: parseInt(authRes.userInfo?.max_connections, 10) || 1,
        activeConnections: parseInt(authRes.userInfo?.active_cons, 10) || 0,
      };

      onAddPlaylist(newPlaylist, liveStreams, vodStreams, seriesList, {
        live: liveCats,
        movie: vodCats,
        series: seriesCats,
      });

      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to connect to Xtream Codes server.');
    } finally {
      setIsLoading(false);
    }
  };

  // Submit M3U URL Playlist
  const handleConnectM3uUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!m3uUrl) {
      setErrorMessage('Please enter a valid M3U or M3U8 URL.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      const playlistId = `playlist-m3u-${Date.now()}`;
      const parsed = await loadAndParseM3u([m3uUrl], playlistId);

      const newPlaylist: Playlist = {
        id: playlistId,
        name: m3uName || 'M3U Playlist',
        type: 'm3u',
        m3uUrl,
        createdAt: Date.now(),
        lastUpdated: Date.now(),
        liveCount: parsed.channels.length,
        movieCount: parsed.movies.length,
        seriesCount: parsed.series.length,
      };

      onAddPlaylist(newPlaylist, parsed.channels, parsed.movies, parsed.series, parsed.categories);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to fetch M3U playlist link.');
    } finally {
      setIsLoading(false);
    }
  };

  // File Upload Reader
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        setFileContent(text);
      };
      reader.readAsText(file);
    }
  };

  const handleProcessFile = () => {
    if (!fileContent) {
      setErrorMessage('Please choose an .m3u file first.');
      return;
    }

    const playlistId = `playlist-file-${Date.now()}`;
    const parsed = parseM3uContent(fileContent, playlistId);

    const newPlaylist: Playlist = {
      id: playlistId,
      name: fileName || 'Uploaded File Playlist',
      type: 'm3u',
      createdAt: Date.now(),
      lastUpdated: Date.now(),
      liveCount: parsed.channels.length,
      movieCount: parsed.movies.length,
      seriesCount: parsed.series.length,
    };

    onAddPlaylist(newPlaylist, parsed.channels, parsed.movies, parsed.series, parsed.categories);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="max-w-xl overflow-hidden rounded-2xl bg-card p-0">
        <DialogTitle className="sr-only">Add IPTV playlist profile</DialogTitle>
        {/* Header */}
        <div className="p-6 border-b border-white/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">Add Playlist</h2>
              <p className="text-xs text-white/60">Xtream Codes API, M3U URL, or Local File</p>
            </div>
          </div>

          <Button
            onClick={onClose}
            variant="outline"
            size="icon"
          >
            <X />
          </Button>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-3 gap-1 p-2 border-b border-white/20 text-xs font-medium text-center">
          <button
            onClick={() => {
              setActiveTab('xtream');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'xtream' ? 'bg-white/10 text-white ring-1 ring-white' : 'text-white/60 hover:text-white/90'
            }`}
          >
            <Server className="w-3.5 h-3.5" /> Xtream
          </button>
          <button
            onClick={() => {
              setActiveTab('m3u');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'm3u' ? 'bg-white/10 text-white ring-1 ring-white' : 'text-white/60 hover:text-white/90'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" /> M3U Link
          </button>
          <button
            onClick={() => {
              setActiveTab('file');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'file' ? 'bg-white/10 text-white ring-1 ring-white' : 'text-white/60 hover:text-white/90'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> File
          </button>
        </div>

        {/* Body Form */}
        <div className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3.5 bg-white/10 border border-white/40 rounded-2xl text-white text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-white/10 border border-white/40 rounded-2xl text-white text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* TAB 1: Xtream Codes */}
          {activeTab === 'xtream' && (
            <form onSubmit={handleConnectXtream} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-white/60 font-medium mb-1">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. My Premium IPTV"
                  value={xtreamName}
                  onChange={(e) => setXtreamName(e.target.value)}
                  className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition"
                  required
                />
              </div>

              <div>
                <label className="block text-white/60 font-medium mb-1">Server URL</label>
                <input
                  type="text"
                  placeholder="http://iptv-server.com:8080"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-white/60 font-medium mb-1">Username</label>
                  <input
                    type="text"
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-white/60 font-medium mb-1">Password</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition font-mono"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 mt-2 rounded-xl bg-white hover:bg-white/85 text-black font-medium text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Authenticating & Syncing...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" /> Connect Xtream Account
                  </>
                )}
              </button>
            </form>
          )}

          {/* TAB 2: M3U Link */}
          {activeTab === 'm3u' && (
            <form onSubmit={handleConnectM3uUrl} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-white/60 font-medium mb-1">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sports M3U Playlist"
                  value={m3uName}
                  onChange={(e) => setM3uName(e.target.value)}
                  className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition"
                  required
                />
              </div>

              <div>
                <label className="block text-white/60 font-medium mb-1">M3U / M3U8 Direct URL</label>
                <input
                  type="url"
                  placeholder="https://example.com/playlist.m3u"
                  value={m3uUrl}
                  onChange={(e) => setM3uUrl(e.target.value)}
                  className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition font-mono"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 mt-2 rounded-xl bg-white hover:bg-white/85 text-black font-medium text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" /> Fetching & Parsing M3U...
                  </>
                ) : (
                  <>
                    <LinkIcon className="w-4 h-4" /> Load M3U Playlist
                  </>
                )}
              </button>
            </form>
          )}

          {/* TAB 3: File Upload */}
          {activeTab === 'file' && (
            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-white/60 font-medium mb-1">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. My Saved Channels"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="w-full bg-transparent border border-white/20 rounded-xl px-4 py-2.5 text-white outline-none focus:border-white transition"
                />
              </div>

              <div className="border border-dashed border-white/20 hover:border-white rounded-2xl p-6 text-center cursor-pointer transition">
                <input
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="m3u-file-input"
                />
                <label htmlFor="m3u-file-input" className="cursor-pointer block space-y-2">
                  <Upload className="w-8 h-8 text-white mx-auto" />
                  <p className="font-semibold text-white">Click to upload .m3u or .m3u8 playlist file</p>
                  <p className="text-[11px] text-white/50">
                    {fileContent ? 'File loaded! Ready to import.' : 'Supports standard IPTV .m3u format'}
                  </p>
                </label>
              </div>

              <button
                onClick={handleProcessFile}
                disabled={!fileContent}
                className="w-full py-3 rounded-xl bg-white hover:bg-white/85 text-black font-medium text-xs flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                Import Uploaded Playlist
              </button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
