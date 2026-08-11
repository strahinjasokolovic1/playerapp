import React, { useState, useEffect } from 'react';
import { X, Tv, Server, Link as LinkIcon, Upload, Sparkles, Check, AlertCircle, RefreshCw, ChevronLeft } from 'lucide-react';
import { Playlist, XtreamCredentials } from '../types';
import { XtreamClient } from '../utils/xtreamClient';
import { parseM3uContent } from '../utils/m3uParser';
import { DEMO_PLAYLIST } from '../data/demoPlaylist';
import { isBackKey } from '../utils/tizen';
import { buildApiUrl } from '../lib/api';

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
  const [activeTab, setActiveTab] = useState<'xtream' | 'm3u' | 'file' | 'demo'>('xtream');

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
      const proxyUrl = buildApiUrl(`/api/proxy/m3u?url=${encodeURIComponent(m3uUrl)}`);
      const res = await fetch(proxyUrl);
      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }
      const text = await res.text();

      if (!text.includes('#EXTM3U') && !text.includes('#EXTINF')) {
        throw new Error('Downloaded file does not appear to be a valid M3U playlist format.');
      }

      const playlistId = `playlist-m3u-${Date.now()}`;
      const parsed = parseM3uContent(text, playlistId);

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

  // One click demo playlist
  const handleLoadDemo = () => {
    setIsLoading(true);
    setTimeout(() => {
      onAddPlaylist(DEMO_PLAYLIST, [], [], [], { live: [], movie: [], series: [] }); // system handles pre-built demo arrays
      setIsLoading(false);
      onClose();
    }, 400);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
      <div className="bg-[#0a0b14] border border-white/10 rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl relative flex flex-col">
        {/* Header */}
        <div className="p-6 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
              <Tv className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Add IPTV Playlist Profile</h2>
              <p className="text-xs text-gray-400">Xtream Codes API, M3U URL, or Local File</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-black/80 border border-white/10 text-gray-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-4 p-2 bg-black/40 border-b border-white/10 text-xs font-medium text-center">
          <button
            onClick={() => {
              setActiveTab('xtream');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-2xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'xtream' ? 'bg-blue-600 text-white font-bold shadow-md' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Server className="w-3.5 h-3.5" /> Xtream
          </button>
          <button
            onClick={() => {
              setActiveTab('m3u');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-2xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'm3u' ? 'bg-blue-600 text-white font-bold shadow-md' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" /> M3U Link
          </button>
          <button
            onClick={() => {
              setActiveTab('file');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-2xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'file' ? 'bg-blue-600 text-white font-bold shadow-md' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> File
          </button>
          <button
            onClick={() => {
              setActiveTab('demo');
              setErrorMessage('');
            }}
            className={`py-2.5 rounded-2xl transition flex items-center justify-center gap-1.5 ${
              activeTab === 'demo' ? 'bg-emerald-600 text-white font-bold shadow-md' : 'text-gray-400 hover:text-gray-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Free Demo
          </button>
        </div>

        {/* Body Form */}
        <div className="p-6 space-y-4">
          {errorMessage && (
            <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-2xl text-rose-400 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-emerald-400 text-xs flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* TAB 1: Xtream Codes */}
          {activeTab === 'xtream' && (
            <form onSubmit={handleConnectXtream} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-gray-400 font-medium mb-1">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. My Premium IPTV"
                  value={xtreamName}
                  onChange={(e) => setXtreamName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition"
                  required
                />
              </div>

              <div>
                <label className="block text-gray-400 font-medium mb-1">Server URL</label>
                <input
                  type="text"
                  placeholder="http://iptv-server.com:8080"
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 font-medium mb-1">Username</label>
                  <input
                    type="text"
                    placeholder="Username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-gray-400 font-medium mb-1">Password</label>
                  <input
                    type="password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition font-mono"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 mt-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition disabled:opacity-50"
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
                <label className="block text-gray-400 font-medium mb-1">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. Sports M3U Playlist"
                  value={m3uName}
                  onChange={(e) => setM3uName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition"
                  required
                />
              </div>

              <div>
                <label className="block text-gray-400 font-medium mb-1">M3U / M3U8 Direct URL</label>
                <input
                  type="url"
                  placeholder="https://example.com/playlist.m3u"
                  value={m3uUrl}
                  onChange={(e) => setM3uUrl(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition font-mono"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3 mt-2 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition disabled:opacity-50"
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
                <label className="block text-gray-400 font-medium mb-1">Playlist Name</label>
                <input
                  type="text"
                  placeholder="e.g. My Saved Channels"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-full px-4 py-2.5 text-white outline-none focus:border-blue-500/60 transition"
                />
              </div>

              <div className="border-2 border-dashed border-white/10 hover:border-blue-500/50 rounded-2xl p-6 text-center cursor-pointer transition bg-white/5">
                <input
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="m3u-file-input"
                />
                <label htmlFor="m3u-file-input" className="cursor-pointer block space-y-2">
                  <Upload className="w-8 h-8 text-blue-400 mx-auto" />
                  <p className="font-bold text-white">Click to upload .m3u or .m3u8 playlist file</p>
                  <p className="text-[10px] text-gray-500">
                    {fileContent ? 'File loaded! Ready to import.' : 'Supports standard IPTV .m3u format'}
                  </p>
                </label>
              </div>

              <button
                onClick={handleProcessFile}
                disabled={!fileContent}
                className="w-full py-3 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition disabled:opacity-50"
              >
                Import Uploaded Playlist
              </button>
            </div>
          )}

          {/* TAB 4: Demo Playlist */}
          {activeTab === 'demo' && (
            <div className="space-y-4 text-xs text-center py-2">
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-gray-200 text-left space-y-2">
                <div className="flex items-center gap-2 font-bold text-emerald-400">
                  <Sparkles className="w-4 h-4" /> IBO Demo Premium Playlist
                </div>
                <p className="text-[11px] text-gray-300">
                  Includes 16 live 4K/HD public channels (NASA TV, Bloomberg, Red Bull TV, DW News, France24, Classic Movies, Nature 4K), 10 movies, and 4 multi-season TV shows!
                </p>
              </div>

              <button
                onClick={handleLoadDemo}
                disabled={isLoading}
                className="w-full py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition"
              >
                Load Instant Demo Playlist
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
