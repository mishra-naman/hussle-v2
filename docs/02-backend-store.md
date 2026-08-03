# 02 — Store & Auth

Two files: `store.js` (persistence) and `auth.js` (password hashing +
session tokens). Combined, they're under 100 lines.

## `store.js` — a JSON file pretending to be a database

The entire "database" is one file: `backend/storage/db.json`. Every request
reads it, mutates in memory, writes it back.

```js
const EMPTY_DATABASE = { users: [], sessions: [], platforms: [], collections: [], saves: [] };

export function readDatabase() {
  ensureDatabaseFile();
  try {
    const parsed = JSON.parse(readFileSync(DATABASE_PATH, "utf8"));
    return { users: […], sessions: […], platforms: […], collections: […], saves: […] };
  } catch {
    return structuredClone(EMPTY_DATABASE);
  }
}

export function writeDatabase(database) {
  ensureStorageDirectory();
  writeFileSync(DATABASE_PATH, JSON.stringify(database, null, 2), "utf8");
}
```

Reading each field with `Array.isArray(parsed.x) ? parsed.x : []` is
deliberate: it makes the code forgiving of schema drift. Add a new array
type? Old on-disk copies still load; the new field starts empty.

### Why this is fine for now

- **Small data**: hundreds of saves per user, a handful of users during dev.
- **Single writer**: one Node process, so no concurrency contention.
- **Human-inspectable**: open `db.json` in an editor when a bug is weird.
- **Zero setup**: no docker, no migrations, no schema files.

### Where it breaks

- **Concurrent writes**: `writeFileSync` is atomic per-call but two requests
  arriving simultaneously will overwrite each other's changes. Fine for a
  single-user demo, catastrophic under real load.
- **Large data**: parsing a 50 MB JSON file per request is not scalable.
- **Backups**: your only backup strategy is `cp db.json db.json.bak`.

```
ponytail: file-backed JSON. Swap for SQLite (better-sqlite3) at ~10k rows
          per table or the first user complaint about stale data.
          The swap is well-scoped: replace readDatabase / writeDatabase
          with SELECT / INSERT wrappers; nothing else in the codebase
          knows about persistence.
```

## `auth.js` — passwords and sessions

Three responsibilities in one file:

### `hashPassword(password)`

PBKDF2-SHA256, 310,000 iterations, per-user 16-byte random salt, 32-byte
derived key. Returns `salt:hash` as a single string (both hex).

- **Why PBKDF2**: it's in Node's stdlib. No npm install, no supply-chain
  audit, no version drift. bcrypt/argon2 are stronger against GPU attacks
  but require a native module.
- **Why 310k iterations**: OWASP's 2023 recommendation for PBKDF2-SHA256.
  Increase later; verify existing hashes still work (store the iteration
  count if you'll need to change it per-user).

### `verifyPassword(password, storedValue)`

Splits `salt:hash`, re-derives, compares with `timingSafeEqual`. The
timing-safe comparison prevents an attacker from measuring how long the
comparison takes to figure out which byte was wrong.

Length mismatch → return `false` immediately (they can't both compare).

### `createSession(userId)`

Generates a random 32-byte hex token. That's the session identifier —
opaque, not signed. The row is persisted in `database.sessions[]`, and
`authenticate()` in `server.js` looks it up by token.

- **Why not JWT**: JWTs are stateless — the token *is* the session data,
  signed. You need a signing key, key rotation, revocation lists. For a
  single-instance app with a JSON store, opaque tokens are simpler and
  revocation is `sessions.filter(…)`.

### `sanitizeUser(user)`

Strips `passwordHash` before sending a user object to the client. Every
place that returns a `user` should route through this — grep it and make
sure.

## How to change it

- **Force-log-out everyone**: delete `database.sessions` in `db.json` (or
  add an admin endpoint that empties it).
- **Change hash iterations**: bump `HASH_ITERATIONS`. Existing hashes still
  verify (same salt, same iterations baked in). New ones use the new count.
- **Session expiry**: `createSession` returns `{ … createdAt, lastSeenAt }`.
  Add `expiresAt` and reject expired sessions in `authenticate()`.
- **Password reset**: today there isn't one. Add a route that emails a
  short-lived one-shot token (store it in a new `passwordResets[]` array).

## Try it

```bash
node -e "
  import('./backend/src/lib/auth.js').then((m) => {
    const stored = m.hashPassword('hunter2');
    console.log('stored:', stored);
    console.log('verify:', m.verifyPassword('hunter2', stored));
    console.log('wrong :', m.verifyPassword('nope', stored));
  });
"
```
