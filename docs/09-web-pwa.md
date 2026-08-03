# 09 — Making Hussle installable

Hussle is a Progressive Web App: users can install it to their home screen,
launch it standalone, use it offline, and (on Android) receive shares from
the system share sheet. Three files carry this:

- `hussle/index.html` — meta tags, manifest link, theme colors
- `hussle/public/manifest.webmanifest` — install metadata + share target
- `hussle/public/sw.js` — offline shell + fetch strategies

## `index.html`

Key lines:

```html
<meta name="theme-color" content="#0b0d10" media="(prefers-color-scheme: dark)" />
<meta name="theme-color" content="#faf9f6" media="(prefers-color-scheme: light)" />
<link rel="manifest" href="/manifest.webmanifest" />
<link rel="icon" type="image/svg+xml" href="/icon.svg" />
<link rel="apple-touch-icon" href="/icon.svg" />
```

- **Two `theme-color` metas** — one per color scheme. Browsers pick based on
  the user's OS theme. That's what tints the mobile URL bar to match.
- **SVG icon everywhere** — one file scales for every DPR + iOS launchpad.

## `manifest.webmanifest`

```json
{
  "name": "Hussle",
  "short_name": "Hussle",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0b0d10",
  "theme_color": "#0b0d10",
  "share_target": {
    "action": "/?share",
    "method": "GET",
    "params": { "title": "title", "text": "text", "url": "url" }
  },
  "icons": [
    { "src": "/icon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any maskable" }
  ]
}
```

- **`display: "standalone"`** removes the browser chrome once installed.
- **`share_target`** — on Android, Hussle appears in the share sheet.
  When the user picks it, the browser navigates to `/?share&url=…&title=…`.
  `HussleApp.readShareIntent()` reads those params in a `useState`
  initializer and pre-opens the composer.
- **`purpose: "any maskable"`** — one icon fills both the regular icon
  slot and Android's masked (rounded/squircle) tile.

## `sw.js` — offline shell

Hand-rolled service worker, ~60 lines, no workbox. Two strategies:

```js
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith("/api/") || url.port === "4000") {
    event.respondWith(networkFirst(request));
  } else if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
```

- **API: network-first.** Live data wins; fall back to cache when offline
  so `/api/bootstrap` and `/api/saves/:id/reader` still work in the tunnel.
- **Static: stale-while-revalidate.** Return the cached HTML/JS/CSS
  instantly, refresh in the background. Next reload gets the newer version.
- **`skipWaiting()` + `clients.claim()`** on install/activate so a new SW
  takes over without an extra reload.

### Cache versioning

```js
const VERSION = "hussle-v1";
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
  );
});
```

Bumping `VERSION` on release wipes the old cache. Without this line you'd
serve six-week-old JS forever.

### Dev vs prod

`main.jsx`:

```js
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
```

Skipping the SW in dev is a hard-won habit — Vite's HMR fights with a cache
that thinks it knows better than the network. Ship the SW in production
builds only.

## Testing the install flow locally

```bash
cd hussle
npm run build
npm run preview
# → open http://localhost:4173, open DevTools > Application
# → Manifest tab should show all fields, Service Workers tab shows sw.js
# → address bar shows an "Install" affordance on desktop Chrome/Edge
```

## Verifying offline

1. In the built app, load the page once.
2. Kill the backend (Ctrl-C on `npm run dev:api`).
3. Reload. The shell still renders; live API calls will fall back to
   whatever the SW cached from prior successful responses.

## Publishing

Static host — anything works. The simplest paths:

- **Netlify / Vercel / Cloudflare Pages**: drop `hussle/dist/` after
  `npm run build`, done. No server config; the SW and manifest serve as
  static files.
- **GitHub Pages**: same, but set the `base` in `vite.config.js` to your
  repo path if you're not using a custom domain.
- **Your own host**: any static file server with correct MIME types.
  `.webmanifest` should be `application/manifest+json`; most servers
  already do this. If not, add one line to your server config.

Set `VITE_API_URL` at build time to point the client at your deployed
backend:

```bash
VITE_API_URL=https://api.hussle.app npm run build
```

## Extending

- **Push notifications**: add `notificationclick` in `sw.js`, wire an
  admin endpoint that stores subscriptions and calls `webpush.sendNotification`.
- **Background sync**: queue mutations while offline in IndexedDB, replay
  on `sync` event.
- **Better icons**: the current SVG is minimal. Design a real one and
  ship rasterized PNG sizes (192×192, 512×512) alongside — some Android
  variants still prefer PNGs.
