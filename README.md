# PlayerApp IPTV

## Local run

Prerequisite: Node.js 22

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` plus `VITE_SUPABASE_ANON_KEY`
3. Run the app: `npm run dev`

Local `npm run dev` runs Express + Vite together. Stream proxy and ffmpeg subtitle extract exist only in that local server.

## Production (Vercel)

Deploy the same repo to Vercel. Do **not** set `VITE_BACKEND_URL` — the app uses same-origin `/api/...` Functions:

- `/api/health`
- `/api/xtream`
- `/api/proxy/m3u`
- `/api/proxy/subtitle`

Video plays **directly** from the IPTV provider (not through Vercel). Embedded ffmpeg subtitle inspect/extract is disabled in production.

Xtream JSON and M3U responses are cached about 20 minutes with `Cache-Control: public, max-age=900`. Vercel already gzip-compresses responses.

## Important

Do not proxy live video through Vercel. That burns bandwidth and hits function timeouts.
