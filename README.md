# PlayerApp IPTV

## Local run

Prerequisite: Node.js 22

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` plus `VITE_SUPABASE_ANON_KEY`
3. Run the app: `npm run dev`

## Frontend + backend split

The project now supports a split deployment:

- frontend on Vercel
- IPTV backend on a separate Node host

Set this on the frontend deployment:

```env
VITE_BACKEND_URL=https://your-backend-host.example.com
```

If `VITE_BACKEND_URL` is empty, the app uses same-origin `/api/...` routes.

## Render free backend deploy

This repo includes [render.yaml](./render.yaml) for the backend.

Render service settings:

- Service type: `Web Service`
- Plan: `Free`
- Runtime: `Node`
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`

After Render deploys, copy the backend URL and set it in Vercel as:

```env
VITE_BACKEND_URL=https://your-render-service.onrender.com
```

Then redeploy Vercel.

## Important limitation

Render free services spin down after idle time. That means the first stream request after inactivity may take time to wake the backend up.
