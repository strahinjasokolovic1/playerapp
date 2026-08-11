import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import http from "http";
import https from "https";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const HOST = process.env.HOST || "0.0.0.0";
  const IPTV_USER_AGENT = "IPTVSmarters/1.0.0 (VLC/3.0.0)";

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

  // Proxy M3U URL requests to avoid browser CORS issues
  app.get("/api/proxy/m3u", async (req, res) => {
    const url = req.query.url as string;
    if (!url) {
      return res.status(400).json({ error: "Missing 'url' query parameter" });
    }

    try {
      const client = url.startsWith("https") ? https : http;
      const proxyReq = client.get(
        url,
        {
          headers: {
            "User-Agent": IPTV_USER_AGENT,
            Accept: "*/*",
          },
        },
        (proxyRes) => {
          if (
            proxyRes.statusCode &&
            proxyRes.statusCode >= 300 &&
            proxyRes.statusCode < 400 &&
            proxyRes.headers.location
          ) {
            // Handle redirect
            return res.redirect(`/api/proxy/m3u?url=${encodeURIComponent(proxyRes.headers.location)}`);
          }

          res.setHeader("Content-Type", proxyRes.headers["content-type"] || "text/plain");
          res.setHeader("Access-Control-Allow-Origin", "*");
          proxyRes.pipe(res);
        }
      );

      proxyReq.on("error", (err) => {
        console.error("M3U Proxy Error:", err);
        res.status(500).json({ error: "Failed to fetch M3U playlist: " + err.message });
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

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

  app.listen(PORT, HOST, () => {
    console.log(`IBO Player Pro server running at http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
