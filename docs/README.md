# Hussle — Learning Docs

You're reading this so you can **understand every piece of code** in the repo,
not just use it. Each doc walks through one module top to bottom: what it
does, how it's structured, why it was written that way, and what you could
change to extend it.

The app is a bookmark / read-later / clip-and-organize tool in the same
category as Pocket, Raindrop, Instapaper, or Matter. It ships as three
surfaces backed by one API:

```
┌────────────────────────────┐
│  hussle/  (web PWA, Vite)  │────┐
├────────────────────────────┤    │      HTTPS + Bearer token
│  mobile/  (Expo RN app)    │────┼──►  ┌───────────────────────┐
├────────────────────────────┤    │      │  backend/  (Node http) │
│  Public shared collections │────┘      │  file-backed JSON DB   │
└────────────────────────────┘            └───────────────────────┘
```

- **Backend**: pure Node `http` server, no framework, JSON file store. Small
  enough to read in one sitting. Owns auth, saves, collections, platforms,
  search, import/export, reader-view extraction, and public sharing.
- **Web (`hussle/`)**: React 19 + Vite. Installable PWA (offline shell,
  share-target), light/dark themes, keyboard shortcuts, drag-drop, reader
  view, JSON/HTML import & export, bookmarklet.
- **Mobile (`mobile/`)**: Expo React Native. Was the first client wired to
  the backend and remains functional.

## Docs index

Start at the top and read down; each doc assumes you've read the ones above.

1. [00-architecture.md](./00-architecture.md) — how the three surfaces and
   the backend fit together, request flow, data shapes.
2. [01-backend-server.md](./01-backend-server.md) — `backend/src/server.js`
   walkthrough: routing, auth gating, rate limiting, response shaping.
3. [02-backend-store.md](./02-backend-store.md) — `store.js` + `auth.js`:
   file-backed JSON persistence, PBKDF2 password hashing, session tokens.
4. [03-backend-analyze.md](./03-backend-analyze.md) — `analyze.js`: parsing
   URLs, detecting platforms/types, suggesting collections and tags.
5. [04-backend-search.md](./04-backend-search.md) — `search.js`: how the
   scored full-text search works and how to grow it into a real index.
6. [05-backend-importexport.md](./05-backend-importexport.md) —
   `importexport.js`: Netscape bookmarks HTML parser + writer, JSON export.
7. [06-backend-reader.md](./06-backend-reader.md) — `reader.js`: server-side
   reader-view extractor (title, byline, paragraphs, reading time).
8. [07-web-app.md](./07-web-app.md) — the Vite React app end-to-end: entry
   points, routing, auth flow, `HussleApp` orchestrator, modals.
9. [08-web-hooks-utils.md](./08-web-hooks-utils.md) — `hooks.js`, `utils.js`,
   `components.jsx`: small reusable building blocks and why they exist.
10. [09-web-pwa.md](./09-web-pwa.md) — `manifest.webmanifest`, `sw.js`,
    theming, share target, and how to install/publish the PWA.
11. [10-mobile-app.md](./10-mobile-app.md) — Expo app structure, API client,
    AsyncStorage session, and where it diverges from the web.
12. [11-shipping.md](./11-shipping.md) — running locally, publishing the web
    build, deploying the backend, environment variables, next steps.

## Running the whole thing

```bash
# 1) start the API on http://localhost:4000
npm run dev:api

# 2) in a second shell — the web PWA on http://localhost:5173
npm run dev:web

# 3) or the mobile app (Expo dev server)
npm run dev:mobile
```

Demo login: `demo@hussle.app` / `Password123!`.
