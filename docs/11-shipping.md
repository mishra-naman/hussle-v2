# 11 — Shipping

Publishing checklist for the web app + backend. The mobile app has its own
Expo path (EAS Build → App Store / Play Store) that's out of scope here.

## Environment variables

| Var | Where | Purpose |
|---|---|---|
| `PORT` | backend | Port the http server listens on (default `4000`) |
| `VITE_API_URL` | web build-time | Points the client at your deployed backend |
| `EXPO_PUBLIC_API_URL` | mobile build-time | Same for the RN app |

Set them at build/deploy time, not in source. Never commit a real API URL
to git; use a `.env` file plus `.env.example` for reference.

## Local run

```bash
# terminal 1 — backend
npm run dev:api

# terminal 2 — web
VITE_API_URL=http://localhost:4000 npm run dev:web

# optional terminal 3 — mobile
EXPO_PUBLIC_API_URL=http://192.168.1.20:4000 npm run dev:mobile
```

## Production build

```bash
# web bundle → hussle/dist/
VITE_API_URL=https://api.example.com npm --prefix hussle run build

# backend has no build step (it's plain Node ESM)
npm --prefix backend start
```

## Deploying the backend

The backend is one Node process reading/writing `backend/storage/db.json`.
That means:

- **You need a persistent disk** (or swap the store — see [02](./02-backend-store.md)).
- **Only one instance.** Two processes writing the same file overwrite
  each other. If you want horizontal scale, migrate to SQLite or Postgres
  first.

Options that fit that model:

- **Fly.io** (`fly launch` picks Node automatically; add a volume for
  `backend/storage`).
- **Railway / Render / Northflank** — same story, one dyno + one volume.
- **A single VPS** — `pm2 start src/server.js` behind nginx.

Health check: `GET /health` returns `200` with the current DB path.

## Deploying the web PWA

Any static host. `hussle/dist/` after `npm run build` is fully
self-contained.

- **Netlify / Vercel / Cloudflare Pages** — connect the repo, set
  `hussle/` as the base directory, set `VITE_API_URL`, deploy.
- **GitHub Pages** — `npm run build`, push `dist/` to the `gh-pages`
  branch (or use an action). If not on a custom domain, add
  `base: "/repo-name/"` in `vite.config.js`.
- **Your own nginx** — `alias /var/www/hussle;` with
  `try_files $uri /index.html;` so hash routes work.

Make sure the SW is served with `Content-Type: application/javascript` and
`.webmanifest` as `application/manifest+json`. Most hosts already do this;
if not, add a MIME rule.

## HTTPS

The service worker only registers over HTTPS (or `localhost`). Every free
host today gives you HTTPS by default. If you're rolling your own, use
Caddy (auto-Let's Encrypt) or nginx + certbot.

## CORS

`backend/src/server.js` currently sets `Access-Control-Allow-Origin: *`.
Fine for a hobby app. In production, lock it to your web app's origin:

```js
response.setHeader("Access-Control-Allow-Origin", process.env.ALLOWED_ORIGIN || "*");
```

## Rate limit ceiling

`RATE_MAX = 240` requests/minute per IP in the current in-memory limiter.
Bump it up or down based on your traffic pattern; swap for Redis if you
run more than one backend instance ([01](./01-backend-server.md)).

## Backup / restore

Your entire database is one file: `backend/storage/db.json`. A shipping
system should snapshot it:

```bash
# cron every 15 min
cp -a backend/storage/db.json /backups/db-$(date +%s).json

# rotate — keep last 96 (24h)
ls -1t /backups/db-*.json | tail -n +97 | xargs -r rm
```

When you swap for a real DB, use its own backup story.

## Cost

Zero to start.

- Web bundle is ~68 KB gzipped — fits in any free tier.
- Backend memory is <100 MB; free Fly/Railway/Render tiers handle it.
- Storage is one JSON file measured in KB per user.

## What's still to do to call it "prod-grade"

Ship these before real users hit it in numbers:

1. **Real DB**: SQLite via `better-sqlite3`. Swap `store.js`, keep the
   API. Solves the concurrent-write hazard.
2. **HTTPS on the API domain**. TLS termination on your host, or Caddy in
   front of the Node process.
3. **Structured logs**. Replace `console.error` with `pino` or an ndjson
   logger; ship to Datadog / Better Stack / your own tail.
4. **Session expiry**. Add `expiresAt` in `createSession`; deny expired
   tokens in `authenticate`.
5. **Password reset flow**. Send-email + one-shot-token; small addition
   to `auth.js` + a couple of new routes.
6. **Icon polish**. The current SVG is minimal; ship real rasters (192,
   512) alongside for Android.
7. **Analytics** (optional). Plausible/Umami give you page-view counts
   without cookies.

Everything above is a scoped change against a known file — none of them
require restructuring the app.
