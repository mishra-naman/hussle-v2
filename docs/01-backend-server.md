# 01 — `backend/src/server.js` walkthrough

One file. Native `node:http`. No Express, no middleware chain. Reading it
top-to-bottom shows you exactly how a request becomes a JSON response.

## Anatomy

```
┌─ imports (analyze, auth, seed, store, search, importexport, reader) ──┐
│                                                                        │
├─ constants (PORT, palette, rate-limit config)                          │
│                                                                        │
├─ ensureDemoAccount()   ← seeds the demo user on first run             │
│                                                                        │
├─ http.createServer(async (request, response) => {                      │
│     applyCorsHeaders()                                                 │
│     if OPTIONS → 204                                                   │
│     if checkRate fails → 429                                           │
│     parse URL                                                          │
│                                                                        │
│     // Public routes (no auth required)                                │
│     GET  /health                                                       │
│     GET  /api/public/collections/:slug                                 │
│     POST /api/auth/register                                            │
│     POST /api/auth/login                                               │
│                                                                        │
│     // Authenticate — from here on, `auth = { user, session }`         │
│                                                                        │
│     POST   /api/auth/logout                                            │
│     GET    /api/bootstrap                                              │
│     GET    /api/search?q=…                                             │
│     GET    /api/export?format=json|html                                │
│     POST   /api/import                                                 │
│     POST   /api/saves/analyze                                          │
│     GET    /api/saves/:id/reader                                       │
│     POST   /api/saves                                                  │
│     PATCH  /api/saves/:id                                              │
│     DELETE /api/saves/:id                                              │
│     POST   /api/collections                                            │
│     POST   /api/collections/:id/share                                  │
│     DELETE /api/collections/:id                                        │
│     PATCH  /api/platforms/:id                                          │
│                                                                        │
│     → 404 if nothing matched                                           │
│  })                                                                    │
│                                                                        │
├─ server.listen(PORT)                                                   │
│                                                                        │
├─ helpers: readJsonBody, sendJson, authenticate, checkRate,             │
│           normalizeTags, buildBootstrapPayload, serialize*             │
└────────────────────────────────────────────────────────────────────────┘
```

## Why no Express?

- Every "middleware" in this app is one function. Wiring them into an
  Express chain adds indirection without hiding complexity.
- Node's `http` module is stable, has no supply-chain risk, and boots
  instantly. When you outgrow it, you swap in Fastify or Hono in ~50 lines.

## Auth gating

The file separates public routes (before `authenticate()`) from private
ones (after). This is the single most important structural rule; misplacing
a route here would either leak private data or lock out a public endpoint.

```js
// Public
if (request.method === "GET" && url.pathname === "/health") { … return; }
if (request.method === "GET" && url.pathname.startsWith("/api/public/…")) { … return; }
if (request.method === "POST" && url.pathname === "/api/auth/register") { … return; }
if (request.method === "POST" && url.pathname === "/api/auth/login") { … return; }

// Everything below requires a valid Bearer token
const auth = authenticate(request, database);
if (!auth) { sendJson(response, 401, …); return; }
```

`authenticate()` (bottom of the file) looks up the token in
`database.sessions` and returns `{ session, user }` or `null`. If a route
below the gate ever forgets its `if (!auth)` guard, the token is still
required — so this is fail-safe.

## Rate limiting

`checkRate(request)` is a sliding-window in-memory counter keyed by
`x-forwarded-for` or the remote address. 240 requests / 60s per IP. When the
map grows past 5000 keys, the oldest 1000 entries get evicted so memory
stays bounded even under bot traffic.

```
ponytail: in-memory only. If you run more than one node process,
          each has its own bucket — swap for redis when you scale.
```

## `readJsonBody`

A tiny Promise wrapper around the `data`/`end` events. Rejects if the body
exceeds 5MB — enough for large bookmark imports, small enough that a
malicious client can't OOM the process.

## The heavy lifter: `buildBootstrapPayload`

`GET /api/bootstrap` returns everything the client needs to render in one
shot. This is a deliberate design: the client is dumb about caching, the
server hands over the world.

- Filters `saves`, `collections`, `platforms` by `userId`.
- Sorts collections by `count desc, label asc`.
- Sorts saves by `createdAt desc`.
- Builds a top-24 tag cloud with counts.
- Computes summary stats: `saveCount`, `favoriteCount`, `archivedCount`,
  `connectedPlatformCount`, `tagCount`.

The client (`HussleApp.jsx`) never derives any of this — it just renders.
Any time state changes, the client refetches `bootstrap`. That's coarse but
it means there's no stale-state bug class to worry about. For an app with
hundreds of saves per user, this is still one JSON parse per action —
imperceptible.

## Serializers

`serializeCollection`, `serializePlatform`, `serializeSave`, `publicSave`
translate internal rows into the exact shape the client expects. They also
**join** — a save is returned with `platformLabel`, `platformColor`,
`collectionLabel`, `collectionColor` baked in — so the UI can render
without looking anything up. Cheap because the whole DB is in memory.

`publicSave` deliberately omits `userId`, `note`, `archived`, and other
private fields — never assume "if I forget to strip it, it won't matter."
Anonymous readers only see what `publicSave` chooses to expose.

## How to add a route

1. Decide: **public or private?** Place it above or below the auth gate.
2. Match method + path with an `if (request.method === … && url.pathname === …)`.
3. `body = await readJsonBody(request)` if it's a POST/PATCH.
4. Validate. Reply with `sendJson(response, 400|404|…, { message })` on
   any bad input — client code shows these strings to the user.
5. Mutate `database`, call `writeDatabase(database)` **once at the end**.
6. `sendJson(response, 200|201, serializeThing(…))`.

That's it. Every existing route in the file is an example of this shape.

## Try it

```bash
# Start it
npm run dev:api

# Health
curl http://localhost:4000/health

# Login as demo and grab the token
TOKEN=$(curl -s -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@hussle.app","password":"Password123!"}' | jq -r .token)

# Full bootstrap payload
curl -s http://localhost:4000/api/bootstrap -H "Authorization: Bearer $TOKEN" | jq

# Search
curl -s "http://localhost:4000/api/search?q=roman" -H "Authorization: Bearer $TOKEN" | jq
```
