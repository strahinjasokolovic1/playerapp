# PlayerApp IPTV

## Local run

Prerequisite: Node.js 22

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` plus `VITE_SUPABASE_ANON_KEY`
3. Run the app: `npm run dev`

Local `npm run dev` runs Express + Vite together. Full `/api/proxy/stream` exists only on that local Express (or another Express host). Leave `VITE_BACKEND_URL` empty locally so the UI talks to the same process.

## Production (Vercel UI)

Deploy the frontend to Vercel. Vite inlines `VITE_*` at **build** time — change env, then **Redeploy**.

### Vercel-only `/api`

Leave `VITE_BACKEND_URL` unset. Same-origin Functions:

- `/api/health`
- `/api/xtream`
- `/api/proxy/m3u`
- `/api/proxy/subtitle`
- `/api/proxy/hls` (short-lived; easy to hit timeouts)

Video should play **directly** from the IPTV provider when possible. Do not proxy live video through Vercel.

Xtream JSON and M3U responses are cached about 20 minutes with `Cache-Control: public, max-age=900`.

### Vercel UI + Oracle Express

Set on Vercel (no trailing slash):

```
VITE_BACKEND_URL=http://ORACLE_PUBLIC_IP:3000
```

The browser then calls Oracle for `/api/xtream`, M3U, HLS proxy, subtitles, and ffmpeg inspect/extract. `/api/proxy/stream` stays **local-dev only**. HLS playlist rewrite paths resolve against the Oracle origin.

On the Oracle VM (Ubuntu ARM is fine with the repo `Dockerfile`):

1. Open TCP **22** and **3000** on the VCN security list and in `iptables` (Oracle images often block extra ports until you add INPUT rules).
2. Clone or copy this repo, then:

```bash
docker build -t ibo .
docker run -d --name ibo --restart unless-stopped \
  -p 3000:3000 \
  -e HOST=0.0.0.0 \
  -e PORT=3000 \
  ibo
```

Supabase build-args on Oracle are optional if the UI stays on Vercel.

3. Check `http://ORACLE_PUBLIC_IP:3000/api/health`, then redeploy Vercel with `VITE_BACKEND_URL` set.

HLS segments through Oracle count against Always Free egress (~10 TB/month).

## Important

Do not proxy live video through Vercel. That burns bandwidth and hits function timeouts.
