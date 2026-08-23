import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import http from "http";
import https from "https";
import { spawn } from "child_process";
import ffmpegPath from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const HOST = process.env.HOST || "0.0.0.0";
  const IPTV_USER_AGENT = "IPTVSmarters/1.0.0 (VLC/3.0.0)";
  const ffprobePath = ffprobeStatic.path;
  const subtitleProbeCache = new Map<string, { expiresAt: number; tracks: any[] }>();
  const localServerBaseUrl = `http://127.0.0.1:${PORT}`;

  const inferSubtitleFormat = (url: string, contentType?: string): "srt" | "vtt" | null => {
    const lowerUrl = url.toLowerCase();
    const lowerType = (contentType || "").toLowerCase();

    if (lowerUrl.includes(".vtt") || lowerType.includes("text/vtt")) return "vtt";
    if (lowerUrl.includes(".srt") || lowerType.includes("subrip")) return "srt";
    return null;
  };

  const convertSrtToVtt = (srtText: string) => {
    const normalized = srtText.replace(/^\uFEFF/, "").replace(/\r+/g, "");
    const body = normalized.replace(
      /(\d{2}:\d{2}:\d{2}),(\d{3})/g,
      "$1.$2"
    );
    return `WEBVTT\n\n${body}`;
  };

  const getSubtitleProbeCacheKey = (streamUrl: string) => streamUrl;

  const runSubtitleProbe = async (inputUrl: string) => {
    const args = [
      "-v",
      "error",
      "-rw_timeout",
      "12000000",
      "-analyzeduration",
      "5M",
      "-probesize",
      "5M",
      "-print_format",
      "json",
      "-show_entries",
      "stream=index,codec_name:stream_tags=language,title",
      "-show_streams",
      "-select_streams",
      "s",
      "-user_agent",
      IPTV_USER_AGENT,
      inputUrl,
    ];

    const result = await new Promise<string>((resolve, reject) => {
      const ffprobe = spawn(ffprobePath, args, { windowsHide: true });
      let stdout = "";
      let stderr = "";
      const killTimer = setTimeout(() => {
        ffprobe.kill("SIGKILL");
        reject(new Error("Subtitle probe timed out"));
      }, 12000);

      ffprobe.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
      });
      ffprobe.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      ffprobe.on("error", (err) => {
        clearTimeout(killTimer);
        reject(err);
      });
      ffprobe.on("close", (code) => {
        clearTimeout(killTimer);
        if (code === 0) {
          resolve(stdout);
          return;
        }
        reject(new Error(stderr || `ffprobe exited with code ${code}`));
      });
    });

    const parsed = JSON.parse(result);
    const tracks = Array.isArray(parsed?.streams)
      ? parsed.streams.map((stream: any) => ({
          streamIndex: stream.index,
          codecName: stream.codec_name,
          language: stream.tags?.language || stream.tags?.LANGUAGE,
          label:
            stream.tags?.title ||
            stream.tags?.TITLE ||
            stream.tags?.language ||
            stream.tags?.LANGUAGE ||
            `Embedded ${stream.index}`,
        }))
      : [];

    return tracks;
  };

  const probeSubtitleStreams = async (streamUrl: string) => {
    const cacheKey = getSubtitleProbeCacheKey(streamUrl);
    const cached = subtitleProbeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.tracks;
    }

    const proxiedStreamUrl = `${localServerBaseUrl}/api/proxy/stream?url=${encodeURIComponent(streamUrl)}`;
    let tracks = await runSubtitleProbe(streamUrl).catch((err) => {
      console.warn("Direct subtitle probe failed:", err);
      return [];
    });
    let extractionMode: "direct" | "proxy" = "direct";

    if (tracks.length === 0) {
      const proxiedTracks = await runSubtitleProbe(proxiedStreamUrl).catch((err) => {
        console.warn("Proxied subtitle probe failed:", err);
        return [];
      });

      if (proxiedTracks.length > 0) {
        tracks = proxiedTracks;
        extractionMode = "proxy";
      }
    }

    subtitleProbeCache.set(cacheKey, {
      expiresAt: Date.now() + 5 * 60 * 1000,
      tracks: tracks.map((track) => ({
        ...track,
        extractionMode,
      })),
    });

    return tracks.map((track) => ({
      ...track,
      extractionMode,
    }));
  };

  app.use(express.json());
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,HEAD,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range, Origin, Referer, Accept");

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  });

  // API Routes
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", app: "IBO Player Pro IPTV" });
  });

  const fetchRemotePlaylist = async (targetUrl: string) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const remoteRes = await fetch(targetUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
          Accept: "*/*",
        },
        redirect: "follow",
        signal: controller.signal,
      });
      const body = await remoteRes.text();
      return {
        status: remoteRes.status,
        contentType: remoteRes.headers.get("content-type") || "text/plain; charset=utf-8",
        body,
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const handleM3uProxy = async (req: express.Request, res: express.Response) => {
    const url = req.query.url as string;
    if (!url) {
      return res.status(400).json({ error: "Missing 'url' query parameter" });
    }

    try {
      const remote = await fetchRemotePlaylist(url);
      if (remote.status >= 400) {
        return res.status(remote.status).json({ error: `Upstream M3U returned HTTP ${remote.status}` });
      }
      res.setHeader("Content-Type", remote.contentType);
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.status(200).send(remote.body);
    } catch (err: any) {
      console.error("M3U Proxy Error:", err);
      res.status(500).json({ error: "Failed to fetch M3U playlist: " + err.message });
    }
  };

  app.get("/api/proxy/m3u", handleM3uProxy);

  // Proxy Xtream Codes API requests
  app.get("/api/xtream", async (req, res) => {
    const { serverUrl, username, password, action, category_id, series_id, vod_id } = req.query;

    if (!serverUrl || !username || !password) {
      return res.status(400).json({ error: "Missing serverUrl, username, or password" });
    }

    let cleanServer = (serverUrl as string).trim();
    if (!cleanServer.startsWith("http://") && !cleanServer.startsWith("https://")) {
      cleanServer = "http://" + cleanServer;
    }
    cleanServer = cleanServer.replace(/\/+$/, "");

    let targetUrl = `${cleanServer}/player_api.php?username=${encodeURIComponent(
      username as string
    )}&password=${encodeURIComponent(password as string)}`;

    if (action) {
      targetUrl += `&action=${encodeURIComponent(action as string)}`;
    }
    if (category_id) {
      targetUrl += `&category_id=${encodeURIComponent(category_id as string)}`;
    }
    if (series_id) {
      targetUrl += `&series_id=${encodeURIComponent(series_id as string)}`;
    }
    if (vod_id) {
      targetUrl += `&vod_id=${encodeURIComponent(vod_id as string)}`;
    }

    try {
      const client = targetUrl.startsWith("https") ? https : http;
      const proxyReq = client.get(
        targetUrl,
        {
          headers: {
            "User-Agent": IPTV_USER_AGENT,
            Accept: "application/json, text/plain, */*",
          },
          timeout: 10000,
        },
        (proxyRes) => {
          let body = "";
          proxyRes.on("data", (chunk) => (body += chunk));
          proxyRes.on("end", () => {
            res.setHeader("Content-Type", "application/json");
            res.setHeader("Access-Control-Allow-Origin", "*");
            try {
              const parsed = JSON.parse(body);
              res.json(parsed);
            } catch {
              res.send(body);
            }
          });
        }
      );

      proxyReq.on("error", (err) => {
        res.status(500).json({ error: "Xtream API request failed: " + err.message });
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/proxy/subtitle", async (req, res) => {
    const rawUrl = req.query.url as string;
    if (!rawUrl) {
      return res.status(400).json({ error: "Missing subtitle URL" });
    }

    try {
      const fetchSubtitleText = (
        targetUrl: string,
        redirectsLeft = 5
      ): Promise<{ body: string; finalUrl: string; contentType: string }> =>
        new Promise((resolve, reject) => {
          if (redirectsLeft <= 0) {
            reject(new Error("Too many redirects while fetching subtitles"));
            return;
          }

          const client = targetUrl.startsWith("https") ? https : http;
          const proxyReq = client.get(
            targetUrl,
            {
              headers: {
                "User-Agent": IPTV_USER_AGENT,
                Accept: "text/plain, text/vtt, application/x-subrip, */*",
              },
              timeout: 15000,
            },
            (proxyRes) => {
              if (
                proxyRes.statusCode &&
                proxyRes.statusCode >= 300 &&
                proxyRes.statusCode < 400 &&
                proxyRes.headers.location
              ) {
                const nextUrl = new URL(proxyRes.headers.location, targetUrl).href;
                proxyRes.resume();
                fetchSubtitleText(nextUrl, redirectsLeft - 1).then(resolve).catch(reject);
                return;
              }

              if (proxyRes.statusCode && proxyRes.statusCode >= 400) {
                reject(new Error(`Subtitle server returned HTTP ${proxyRes.statusCode}`));
                return;
              }

              let body = "";
              proxyRes.setEncoding("utf8");
              proxyRes.on("data", (chunk) => {
                body += chunk;
              });
              proxyRes.on("end", () => {
                resolve({
                  body,
                  finalUrl: targetUrl,
                  contentType: String(proxyRes.headers["content-type"] || ""),
                });
              });
            }
          );

          proxyReq.on("error", reject);
          proxyReq.on("timeout", () => {
            proxyReq.destroy();
            reject(new Error("Subtitle request timed out"));
          });
        });

      const { body, finalUrl, contentType } = await fetchSubtitleText(rawUrl);
      const format = inferSubtitleFormat(finalUrl, contentType);
      if (!format) {
        return res.status(415).json({ error: "Unsupported subtitle format" });
      }

      const output = format === "srt" ? convertSrtToVtt(body) : body.replace(/^\uFEFF/, "");
      res.setHeader("Content-Type", "text/vtt; charset=utf-8");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cache-Control", "no-cache");
      return res.status(200).send(output);
    } catch (err: any) {
      console.error("Subtitle Proxy Error:", err);
      return res.status(500).json({ error: `Failed to fetch subtitle: ${err.message}` });
    }
  });

  app.get("/api/subtitles/inspect", async (req, res) => {
    const streamUrl = req.query.url as string;
    if (!streamUrl) {
      return res.status(400).json({ error: "Missing stream URL" });
    }

    try {
      const tracks = await probeSubtitleStreams(streamUrl);
      return res.json({
        tracks: tracks.map((track) => ({
          id: `embedded-${track.streamIndex}`,
          label: track.label,
          language: track.language,
          format: "vtt",
          url: `/api/subtitles/extract?url=${encodeURIComponent(streamUrl)}&streamIndex=${encodeURIComponent(
            String(track.streamIndex)
          )}&mode=${encodeURIComponent(track.extractionMode || "direct")}`,
        })),
      });
    } catch (err: any) {
      console.error("Subtitle inspect error:", err);
      return res.status(500).json({ error: err.message || "Failed to inspect subtitle streams" });
    }
  });

  app.get("/api/subtitles/extract", async (req, res) => {
    const streamUrl = req.query.url as string;
    const streamIndex = req.query.streamIndex as string;
    const mode = req.query.mode === "proxy" ? "proxy" : "direct";
    if (!streamUrl || !streamIndex) {
      return res.status(400).json({ error: "Missing stream URL or stream index" });
    }

    try {
      res.setHeader("Content-Type", "text/vtt; charset=utf-8");
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Cache-Control", "no-cache");

      const ffmpegInputUrl =
        mode === "proxy"
          ? `${localServerBaseUrl}/api/proxy/stream?url=${encodeURIComponent(streamUrl)}`
          : streamUrl;

      const ffmpegArgs = [
        "-v",
        "error",
        "-analyzeduration",
        "100M",
        "-probesize",
        "100M",
        "-user_agent",
        IPTV_USER_AGENT,
        "-i",
        ffmpegInputUrl,
        "-map",
        `0:${streamIndex}`,
        "-f",
        "webvtt",
        "-",
      ];

      const ffmpeg = spawn(ffmpegPath as string, ffmpegArgs, { windowsHide: true });
      let stderr = "";

      ffmpeg.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      ffmpeg.on("error", (err) => {
        if (!res.headersSent) {
          res.status(500).send(`Subtitle extraction failed: ${err.message}`);
        }
      });
      ffmpeg.on("close", (code) => {
        if (code !== 0 && !res.writableEnded) {
          res.status(500).end(`Subtitle extraction failed: ${stderr || `ffmpeg exited with code ${code}`}`);
        }
      });

      ffmpeg.stdout.pipe(res);
      req.on("close", () => {
        ffmpeg.kill();
      });
    } catch (err: any) {
      console.error("Subtitle extract error:", err);
      if (!res.headersSent) {
        return res.status(500).json({ error: err.message || "Failed to extract subtitle stream" });
      }
    }
  });

  // Stream proxy endpoint to pipe IPTV streams with CORS headers, M3U8 manifest rewriting, and Range request support
  app.get("/api/proxy/stream", async (req, res) => {
    const streamUrl = req.query.url as string;
    if (!streamUrl) {
      return res.status(400).send("Missing stream URL");
    }

    try {
      const requestHeaders: Record<string, string> = {
        "User-Agent": IPTV_USER_AGENT,
        Accept: "*/*",
      };

      const referer = req.headers.referer as string | undefined;
      const origin = req.headers.origin as string | undefined;
      if (referer) requestHeaders["Referer"] = referer;
      if (origin) requestHeaders["Origin"] = origin;

      if (req.headers.range) {
        requestHeaders["Range"] = req.headers.range as string;
      }

      // Helper function to handle redirects server-side up to 5 hops
      const fetchWithRedirects = (
        targetUrl: string,
        headers: Record<string, string>,
        redirectsLeft = 5
      ): Promise<{ proxyRes: http.IncomingMessage; finalUrl: string }> => {
        return new Promise((resolve, reject) => {
          const makeReq = (currUrl: string, hops: number) => {
            if (hops <= 0) {
              return reject(new Error("Too many redirects from stream provider"));
            }

            const client = currUrl.startsWith("https") ? https : http;
            const pReq = client.get(
              currUrl,
              { headers, timeout: 15000 },
              (pRes) => {
                // Clear socket timeout so long video streams do not disconnect
                pReq.setTimeout(0);

                if (
                  pRes.statusCode &&
                  pRes.statusCode >= 300 &&
                  pRes.statusCode < 400 &&
                  pRes.headers.location
                ) {
                  try {
                    const nextUrl = new URL(pRes.headers.location, currUrl).href;
                    pRes.resume(); // consume response stream to free memory
                    makeReq(nextUrl, hops - 1);
                  } catch (e) {
                    reject(e);
                  }
                } else {
                  resolve({ proxyRes: pRes, finalUrl: currUrl });
                }
              }
            );

            pReq.on("error", (err) => {
              reject(err);
            });

            pReq.on("timeout", () => {
              pReq.destroy();
              reject(new Error("Stream request timed out"));
            });
          };

          makeReq(targetUrl, redirectsLeft);
        });
      };

      const { proxyRes, finalUrl } = await fetchWithRedirects(streamUrl, requestHeaders);

      if (proxyRes.statusCode && proxyRes.statusCode >= 400) {
        return res
          .status(proxyRes.statusCode)
          .send(`IPTV Stream Server returned error ${proxyRes.statusCode}`);
      }

      const contentType = (proxyRes.headers["content-type"] || "").toLowerCase();
      const isM3u8 =
        finalUrl.includes(".m3u8") ||
        contentType.includes("mpegurl") ||
        contentType.includes("m3u8") ||
        contentType.includes("apple.mpegurl");

      req.setTimeout(0);
      res.setTimeout(0);
      req.socket?.setTimeout(0);

      // Handle client disconnect (e.g. user closes video player or seeks)
      req.on("close", () => {
        proxyRes.destroy();
      });

      // For M3U8 HLS Playlists, rewrite inner segment and playlist URIs so they route through proxy
      if (isM3u8) {
        let bodyData = "";
        proxyRes.setEncoding("utf8");
        proxyRes.on("data", (chunk) => {
          bodyData += chunk;
        });

        proxyRes.on("end", () => {
          if (bodyData.includes("#EXTM3U") || isM3u8) {
            const lines = bodyData.split(/\r?\n/);
            const rewrittenLines = lines.map((line) => {
              const trimmed = line.trim();
              if (!trimmed) return line;

              if (trimmed.startsWith("#")) {
                return trimmed.replace(/URI="([^"]+)"/g, (_match, uri) => {
                  try {
                    const absUri = new URL(uri, finalUrl).href;
                    return `URI="/api/proxy/stream?url=${encodeURIComponent(absUri)}"`;
                  } catch {
                    return _match;
                  }
                });
              }

              try {
                const absUrl = new URL(trimmed, finalUrl).href;
                return `/api/proxy/stream?url=${encodeURIComponent(absUrl)}`;
              } catch {
                return line;
              }
            });

            const modifiedPlaylist = rewrittenLines.join("\n");
            res.writeHead(200, {
              "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
              "Content-Length": Buffer.byteLength(modifiedPlaylist),
              "Access-Control-Allow-Origin": "*",
              "Access-Control-Allow-Headers": "*",
              "Cache-Control": "no-cache",
            });
            return res.end(modifiedPlaylist);
          } else {
            res.writeHead(proxyRes.statusCode || 200, {
              ...proxyRes.headers,
              "access-control-allow-origin": "*",
              "access-control-allow-headers": "*",
            });
            return res.end(bodyData);
          }
        });

        return;
      }

      // For binary media streams (TS, MP4, MKV, etc.), pipe directly with Range & CORS headers
      const statusCode = proxyRes.statusCode || 200;
      const responseHeaders: Record<string, any> = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "GET, HEAD, OPTIONS",
        "accept-ranges": proxyRes.headers["accept-ranges"] || "bytes",
      };

      if (proxyRes.headers["content-type"]) {
        responseHeaders["content-type"] = proxyRes.headers["content-type"];
      } else if (finalUrl.includes(".mp4")) {
        responseHeaders["content-type"] = "video/mp4";
      } else if (finalUrl.includes(".ts")) {
        responseHeaders["content-type"] = "video/mp2t";
      } else if (finalUrl.includes(".mkv")) {
        responseHeaders["content-type"] = "video/x-matroska";
      }

      if (proxyRes.headers["content-length"]) {
        responseHeaders["content-length"] = proxyRes.headers["content-length"];
      }
      if (proxyRes.headers["content-range"]) {
        responseHeaders["content-range"] = proxyRes.headers["content-range"];
      }

      res.writeHead(statusCode, responseHeaders);
      proxyRes.pipe(res);
    } catch (err: any) {
      console.error("Stream Proxy Exception:", err);
      if (!res.headersSent) {
        res.status(500).send("Error initiating stream: " + err.message);
      }
    }
  });

  // Vite development middleware vs Static Production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`IBO Player Pro server running at http://${HOST}:${PORT}`);
  });
  server.timeout = 0;
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.keepAliveTimeout = 0;
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
