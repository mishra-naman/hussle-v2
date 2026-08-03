# 00 — Architecture

Hussle is intentionally boring: three thin surfaces, one small API, one flat
JSON file on disk. If you can read one file at a time, you can read the whole
system.

## The pieces

```
                     ┌────────────────────────────────┐
                     │  React web app (Vite, hussle/)  │
                     │  · installable PWA              │
                     │  · light/dark, shortcuts        │
                     │  · reader view, share, import   │
                     └──────────────┬─────────────────┘
                                    │  fetch + Bearer token
                                    ▼
┌────────────────────┐   ┌────────────────────────────────┐
│  Expo RN (mobile/) │──►│  Node http server (backend/)   │
└────────────────────┘   │  routes: /api/…                │
                         │  · PBKDF2 auth + session token │
                         │  · in-memory rate limit        │
                         │  · analyze, search, import,    │
                         │    export, reader, share       │
                         └──────────────┬─────────────────┘
                                        │
                                        ▼
                            ┌────────────────────────┐
                            │  storage/db.json (one   │
                            │  flat JSON blob)        │
                            └────────────────────────┘
```

### Why so plain?

Every "prod-grade" tutorial reaches for Express + Prisma + Postgres + Redux +
Tailwind + a monorepo tool. That stack is fine at scale but it also hides
what's actually happening. Hussle keeps the moving parts visible so you can
inspect one file and know exactly what a request does. When something is
worth upgrading later, the doc for that file names the specific swap.

## Request flow — "add a save"

Follow a single click end to end:

1. **User** clicks **+ Add save** in the web app.
   → `HussleApp.jsx` opens `ComposerModal`.
2. User pastes a URL and hits **Analyze**.
   → `api.analyze(token, url)` → `POST /api/saves/analyze`.
3. Backend `server.js`:
   - Passes rate-limit check.
   - Loads the JSON db.
   - Authenticates the Bearer token against `database.sessions`.
   - Calls `analyzeSaveInput(url, userCollections)` from `analyze.js`.
4. `analyze.js` normalizes the URL, detects the platform by hostname, fetches
   the page's `<title>` (with a 3s timeout), extracts keywords, and scores
   each of the user's collections against a keyword table to suggest one.
5. Response comes back JSON. The modal pre-fills the form.
6. User clicks **Save**. `api.createSave(token, body)` → `POST /api/saves`.
7. Backend writes a new save into the JSON db and returns the serialized
   version (joined against platforms + collections).
8. `HussleApp` calls `refresh()` → `GET /api/bootstrap` → re-renders.

## The data

`storage/db.json` is a single object with five arrays. All rows carry
`userId` for isolation; the API filters everything by the authenticated
user before doing anything else.

```jsonc
{
  "users":       [ { "id", "name", "email", "passwordHash", "createdAt" } ],
  "sessions":    [ { "id", "userId", "token", "createdAt", "lastSeenAt" } ],
  "platforms":   [ { "id", "userId", "label", "shortLabel", "color",
                      "connected", "lastSyncedAt", … } ],
  "collections": [ { "id", "userId", "label", "description", "color",
                      "badge", "publicSlug"|null, … } ],
  "saves":       [ { "id", "userId", "platformId", "collectionId",
                      "type", "title", "source", "url", "summary", "note",
                      "tags": string[], "saved": bool, "archived": bool,
                      "createdAt", "updatedAt" } ]
}
```

- **`publicSlug`** on a collection makes it visible to anyone who has the
  URL (via `/api/public/collections/:slug`). Toggle via a POST to
  `/api/collections/:id/share`.
- **`archived`** hides a save from the default list without deleting it.

`serializeSave` in `server.js` joins each save against its platform +
collection so the client never has to look them up.

## Auth model

- **Password hashing**: PBKDF2-SHA256, 310k iterations, per-user salt
  (`auth.js`). No third-party library. Verification uses `timingSafeEqual`.
- **Sessions**: random 32-byte token stored server-side in `sessions[]`. The
  client passes it as `Authorization: Bearer <token>`. Logout drops the row.
- **Public collections**: the only unauthenticated read path, gated by a
  hard-to-guess `publicSlug` (12 hex chars).

## What isn't here

Deliberately skipped, with the upgrade path so you don't guess later:

| Skipped | Add when | Where |
|---|---|---|
| Real DB (Postgres, SQLite) | ~10k saves per user, or you want concurrent writes | `store.js` — swap `readDatabase` / `writeDatabase` for a driver |
| JWT / refresh tokens | you need stateless services or short-lived tokens | `auth.js` — replace `createSession` output with a signed token |
| Search index (lunr, meilisearch) | search on >10k saves feels slow | `search.js` — replace `searchSaves` with an index lookup |
| React Router | you add more than 3 pages | `App.jsx` — swap `useRoute` for `<BrowserRouter>` |
| Redis rate limiter | more than one backend instance | `server.js` `checkRate` |
| Mozilla readability | reader view quality complaints | `reader.js` `parseReader` |

## Reading order

Read these next, in order:

1. `01-backend-server.md` — where every request lands.
2. `02-backend-store.md` — how it persists.
3. `07-web-app.md` — how the UI ties into all of it.

Each doc keeps a **"why"** and **"how to change"** section so you learn the
reasoning, not just the mechanics.
