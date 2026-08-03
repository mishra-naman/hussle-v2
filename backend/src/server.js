import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { analyzeSaveInput } from "./lib/analyze.js";
import { createSession, hashPassword, sanitizeUser, verifyPassword } from "./lib/auth.js";
import { createCollections, createDemoAccount, createPlatforms, createStarterSaves } from "./data/seed.js";
import { ensureDatabaseFile, getDatabasePath, readDatabase, writeDatabase } from "./lib/store.js";
import { searchSaves } from "./lib/search.js";
import { buildBookmarksHtml, buildJsonExport, materializeImport, parseBookmarksHtml, parseJsonExport } from "./lib/importexport.js";
import { extractReader } from "./lib/reader.js";

const PORT = Number(process.env.PORT || 4000);
const COLLECTION_COLOR_PALETTE = ["#7C3AED", "#DB2777", "#059669", "#D97706", "#2563EB", "#0891B2", "#DC2626", "#6D28D9"];

// Rate limiter: in-memory sliding window per IP. ponytail: swap for redis
// once traffic is real.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 240;
const rateBuckets = new Map();

ensureDemoAccount();

const server = http.createServer(async (request, response) => {
  applyCorsHeaders(response);

  if (request.method === "OPTIONS") {
    response.writeHead(204);
    response.end();
    return;
  }

  if (!checkRate(request)) {
    sendJson(response, 429, { message: "Too many requests, slow down." });
    return;
  }

  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  try {
    // ---- Public (unauthenticated) routes ----
    if (request.method === "GET" && url.pathname === "/health") {
      sendJson(response, 200, {
        ok: true,
        databasePath: getDatabasePath(),
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/public/collections/")) {
      const slug = url.pathname.split("/").at(-1);
      const database = readDatabase();
      const collection = database.collections.find((entry) => entry.publicSlug === slug);
      if (!collection) {
        sendJson(response, 404, { message: "Shared collection not found." });
        return;
      }
      const saves = database.saves
        .filter((save) => save.collectionId === collection.id && save.archived !== true)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((save) => publicSave(save, database));
      sendJson(response, 200, {
        collection: {
          label: collection.label,
          description: collection.description,
          color: collection.color,
          badge: collection.badge,
          count: saves.length,
        },
        saves,
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/register") {
      const body = await readJsonBody(request);
      const name = `${body.name || ""}`.trim();
      const email = `${body.email || ""}`.trim().toLowerCase();
      const password = `${body.password || ""}`;

      if (name.length < 2) {
        sendJson(response, 400, { message: "Please enter your name." });
        return;
      }
      if (!email.includes("@")) {
        sendJson(response, 400, { message: "Please enter a valid email." });
        return;
      }
      if (password.length < 8) {
        sendJson(response, 400, { message: "Password must be at least 8 characters." });
        return;
      }

      const database = readDatabase();
      if (database.users.find((user) => user.email === email)) {
        sendJson(response, 409, { message: "An account already exists for that email." });
        return;
      }

      const now = new Date().toISOString();
      const user = { id: randomUUID(), name, email, passwordHash: hashPassword(password), createdAt: now };
      const collections = createCollections(user.id);
      const platforms = createPlatforms(user.id);
      const saves = createStarterSaves(user.id, collections);
      const session = createSession(user.id);

      database.users.push(user);
      database.collections.push(...collections);
      database.platforms.push(...platforms);
      database.saves.push(...saves);
      database.sessions.push(session);
      writeDatabase(database);

      sendJson(response, 201, { token: session.token, user: sanitizeUser(user) });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/auth/login") {
      const body = await readJsonBody(request);
      const email = `${body.email || ""}`.trim().toLowerCase();
      const password = `${body.password || ""}`;

      const database = readDatabase();
      const user = database.users.find((entry) => entry.email === email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        sendJson(response, 401, { message: "Incorrect email or password." });
        return;
      }
      const session = createSession(user.id);
      database.sessions.push(session);
      writeDatabase(database);
      sendJson(response, 200, { token: session.token, user: sanitizeUser(user) });
      return;
    }

    // ---- Authed routes ----
    const database = readDatabase();
    const auth = authenticate(request, database);
    if (!auth) {
      sendJson(response, 401, { message: "Please log in to continue." });
      return;
    }
    auth.session.lastSeenAt = new Date().toISOString();

    if (request.method === "POST" && url.pathname === "/api/auth/logout") {
      database.sessions = database.sessions.filter((session) => session.id !== auth.session.id);
      writeDatabase(database);
      sendJson(response, 200, { ok: true });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/bootstrap") {
      writeDatabase(database);
      sendJson(response, 200, buildBootstrapPayload(database, auth.user.id));
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/search") {
      const q = url.searchParams.get("q") || "";
      const mine = database.saves.filter((entry) => entry.userId === auth.user.id);
      const results = searchSaves(mine, q).map((entry) => serializeSave(entry, database, auth.user.id));
      sendJson(response, 200, { query: q, results });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/export") {
      const collections = database.collections.filter((entry) => entry.userId === auth.user.id);
      const platforms = database.platforms.filter((entry) => entry.userId === auth.user.id);
      const saves = database.saves.filter((entry) => entry.userId === auth.user.id);
      const format = url.searchParams.get("format") || "json";
      if (format === "html") {
        response.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Disposition": `attachment; filename="hussle-bookmarks.html"`,
        });
        response.end(buildBookmarksHtml({ collections, saves }));
        return;
      }
      const payload = buildJsonExport({ user: auth.user, collections, platforms, saves });
      response.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="hussle-export.json"`,
      });
      response.end(JSON.stringify(payload, null, 2));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/import") {
      const body = await readJsonBody(request);
      const source = `${body.source || "html"}`;
      const content = `${body.content || ""}`;
      const existingCollections = database.collections.filter((entry) => entry.userId === auth.user.id);
      const defaultPlatformId = database.platforms.find((entry) => entry.userId === auth.user.id)?.id || "medium";
      let items = [];
      if (source === "html") {
        items = parseBookmarksHtml(content);
      } else if (source === "json") {
        const parsed = safeJson(content);
        const { saves } = parseJsonExport(parsed);
        items = saves.map((entry) => ({
          url: entry.url,
          title: entry.title,
          folder: entry.collectionLabel || "Imported",
          createdAt: entry.createdAt,
        }));
      }
      if (items.length === 0) {
        sendJson(response, 400, { message: "No importable bookmarks were found." });
        return;
      }
      const { saves, createdCollections } = materializeImport(items, {
        userId: auth.user.id,
        existingCollections,
        defaultPlatformId,
      });
      database.collections.push(...createdCollections);
      database.saves.push(...saves);
      writeDatabase(database);
      sendJson(response, 201, {
        importedCount: saves.length,
        newCollections: createdCollections.length,
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/saves/analyze") {
      const body = await readJsonBody(request);
      const collections = database.collections.filter((collection) => collection.userId === auth.user.id);
      const analysis = await analyzeSaveInput(body.url, collections);
      sendJson(response, 200, analysis);
      return;
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/saves/") && url.pathname.endsWith("/reader")) {
      const saveId = url.pathname.split("/").at(-2);
      const save = database.saves.find((entry) => entry.userId === auth.user.id && entry.id === saveId);
      if (!save || !save.url) {
        sendJson(response, 404, { message: "Save not found or missing URL." });
        return;
      }
      try {
        const article = await extractReader(save.url);
        sendJson(response, 200, article);
      } catch (error) {
        sendJson(response, 502, { message: error instanceof Error ? error.message : "Could not fetch the article." });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/saves") {
      const body = await readJsonBody(request);
      const collections = database.collections.filter((collection) => collection.userId === auth.user.id);
      const platforms = database.platforms.filter((platform) => platform.userId === auth.user.id);
      const selectedCollection = collections.find((collection) => collection.id === body.collectionId) || collections[0];
      const selectedPlatform = platforms.find((platform) => platform.id === body.platformId) || platforms[0];

      if (!selectedCollection) {
        sendJson(response, 400, { message: "Create a collection before saving content." });
        return;
      }
      if (!selectedPlatform) {
        sendJson(response, 400, { message: "No platforms are configured for this account." });
        return;
      }
      const title = `${body.title || ""}`.trim();
      if (!title) {
        sendJson(response, 400, { message: "Please provide a title before saving." });
        return;
      }

      const now = new Date().toISOString();
      const save = {
        id: randomUUID(),
        userId: auth.user.id,
        platformId: selectedPlatform.id,
        type: `${body.type || "article"}`.trim() || "article",
        collectionId: selectedCollection.id,
        title,
        source: `${body.source || selectedPlatform.label}`.trim() || selectedPlatform.label,
        url: `${body.url || ""}`.trim(),
        summary: `${body.summary || ""}`.trim(),
        tags: normalizeTags(body.tags),
        saved: body.saved !== false,
        archived: false,
        note: "",
        createdAt: now,
        updatedAt: now,
      };
      database.saves.push(save);
      writeDatabase(database);
      sendJson(response, 201, serializeSave(save, database, auth.user.id));
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/collections") {
      const body = await readJsonBody(request);
      const label = `${body.label || ""}`.trim();
      if (label.length < 2) {
        sendJson(response, 400, { message: "Collection name must be at least 2 characters." });
        return;
      }
      const userCollections = database.collections.filter((collection) => collection.userId === auth.user.id);
      const now = new Date().toISOString();
      const collection = {
        id: randomUUID(),
        userId: auth.user.id,
        label,
        description: `${body.description || "Custom collection"}`.trim(),
        color: body.color || COLLECTION_COLOR_PALETTE[userCollections.length % COLLECTION_COLOR_PALETTE.length],
        badge: `${label.replace(/[^A-Za-z]/g, "").slice(0, 2) || "CL"}`.toUpperCase(),
        publicSlug: null,
        createdAt: now,
        updatedAt: now,
      };
      database.collections.push(collection);
      writeDatabase(database);
      sendJson(response, 201, serializeCollection(collection, database, auth.user.id));
      return;
    }

    if (request.method === "POST" && url.pathname.startsWith("/api/collections/") && url.pathname.endsWith("/share")) {
      const collectionId = url.pathname.split("/").at(-2);
      const body = await readJsonBody(request);
      const collection = database.collections.find((entry) => entry.userId === auth.user.id && entry.id === collectionId);
      if (!collection) {
        sendJson(response, 404, { message: "Collection not found." });
        return;
      }
      if (body.enabled === false) {
        collection.publicSlug = null;
      } else if (!collection.publicSlug) {
        collection.publicSlug = randomBytes(6).toString("hex");
      }
      collection.updatedAt = new Date().toISOString();
      writeDatabase(database);
      sendJson(response, 200, serializeCollection(collection, database, auth.user.id));
      return;
    }

    if (request.method === "DELETE" && url.pathname.startsWith("/api/collections/")) {
      const collectionId = url.pathname.split("/").at(-1);
      const idx = database.collections.findIndex((entry) => entry.userId === auth.user.id && entry.id === collectionId);
      if (idx === -1) {
        sendJson(response, 404, { message: "Collection not found." });
        return;
      }
      const other = database.collections.find((entry) => entry.userId === auth.user.id && entry.id !== collectionId);
      if (!other) {
        sendJson(response, 400, { message: "You must keep at least one collection." });
        return;
      }
      for (const save of database.saves) {
        if (save.userId === auth.user.id && save.collectionId === collectionId) {
          save.collectionId = other.id;
          save.updatedAt = new Date().toISOString();
        }
      }
      database.collections.splice(idx, 1);
      writeDatabase(database);
      sendJson(response, 200, { ok: true, reassignedTo: other.id });
      return;
    }

    if (request.method === "PATCH" && url.pathname.startsWith("/api/platforms/")) {
      const platformId = url.pathname.split("/").at(-1);
      const body = await readJsonBody(request);
      const platform = database.platforms.find((entry) => entry.userId === auth.user.id && entry.id === platformId);
      if (!platform) {
        sendJson(response, 404, { message: "Platform not found." });
        return;
      }
      if (typeof body.connected === "boolean") {
        platform.connected = body.connected;
        platform.lastSyncedAt = body.connected ? new Date().toISOString() : null;
      }
      platform.updatedAt = new Date().toISOString();
      writeDatabase(database);
      sendJson(response, 200, serializePlatform(platform));
      return;
    }

    if (request.method === "PATCH" && url.pathname.startsWith("/api/saves/")) {
      const saveId = url.pathname.split("/").at(-1);
      const body = await readJsonBody(request);
      const save = database.saves.find((entry) => entry.userId === auth.user.id && entry.id === saveId);
      if (!save) {
        sendJson(response, 404, { message: "Save not found." });
        return;
      }
      if (typeof body.saved === "boolean") save.saved = body.saved;
      if (typeof body.archived === "boolean") save.archived = body.archived;
      if (typeof body.title === "string" && body.title.trim()) save.title = body.title.trim();
      if (typeof body.summary === "string") save.summary = body.summary.trim();
      if (typeof body.note === "string") save.note = body.note;
      if (body.collectionId) {
        const collection = database.collections.find((entry) => entry.userId === auth.user.id && entry.id === body.collectionId);
        if (!collection) {
          sendJson(response, 400, { message: "That collection does not exist." });
          return;
        }
        save.collectionId = collection.id;
      }
      if (body.tags) save.tags = normalizeTags(body.tags);
      save.updatedAt = new Date().toISOString();
      writeDatabase(database);
      sendJson(response, 200, serializeSave(save, database, auth.user.id));
      return;
    }

    if (request.method === "DELETE" && url.pathname.startsWith("/api/saves/")) {
      const saveId = url.pathname.split("/").at(-1);
      const targetIndex = database.saves.findIndex((entry) => entry.userId === auth.user.id && entry.id === saveId);
      if (targetIndex === -1) {
        sendJson(response, 404, { message: "Save not found." });
        return;
      }
      database.saves.splice(targetIndex, 1);
      writeDatabase(database);
      sendJson(response, 200, { ok: true });
      return;
    }

    sendJson(response, 404, { message: "Route not found." });
  } catch (error) {
    console.error("[hussle-api] request failed", error);
    sendJson(response, 500, {
      message: error instanceof Error ? error.message : "Unexpected server error."
    });
  }
});

server.listen(PORT, () => {
  console.log(`[hussle-api] listening on http://localhost:${PORT}`);
  console.log(`[hussle-api] database: ${getDatabasePath()}`);
});

function ensureDemoAccount() {
  ensureDatabaseFile();
  const database = readDatabase();
  if (database.users.length > 0) return;
  const demo = createDemoAccount(hashPassword("Password123!"));
  const session = createSession(demo.user.id);
  database.users.push(demo.user);
  database.collections.push(...demo.collections);
  database.platforms.push(...demo.platforms);
  database.saves.push(...demo.saves);
  database.sessions.push(session);
  writeDatabase(database);
}

function applyCorsHeaders(response) {
  response.setHeader("Access-Control-Allow-Origin", "*");
  response.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5_000_000) reject(new Error("Request body is too large."));
    });
    request.on("end", () => {
      if (!body) return resolve({});
      try { resolve(JSON.parse(body)); }
      catch { reject(new Error("Invalid JSON body.")); }
    });
    request.on("error", reject);
  });
}

function safeJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function authenticate(request, database) {
  const header = request.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) return null;
  const session = database.sessions.find((entry) => entry.token === token);
  if (!session) return null;
  const user = database.users.find((entry) => entry.id === session.userId);
  if (!user) return null;
  return { session, user };
}

function checkRate(request) {
  const key = (request.headers["x-forwarded-for"] || request.socket.remoteAddress || "unknown").toString();
  const now = Date.now();
  const bucket = rateBuckets.get(key) || [];
  const recent = bucket.filter((timestamp) => now - timestamp < RATE_WINDOW_MS);
  recent.push(now);
  rateBuckets.set(key, recent);
  if (rateBuckets.size > 5000) {
    // trim oldest to bound memory
    const keys = [...rateBuckets.keys()].slice(0, 1000);
    for (const k of keys) rateBuckets.delete(k);
  }
  return recent.length <= RATE_MAX;
}

function normalizeTags(input) {
  if (Array.isArray(input)) {
    return input.map((value) => `${value}`.trim().toLowerCase()).filter(Boolean).slice(0, 8);
  }
  if (typeof input === "string") {
    return input.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean).slice(0, 8);
  }
  return [];
}

function buildBootstrapPayload(database, userId) {
  const user = database.users.find((entry) => entry.id === userId);
  const collections = database.collections
    .filter((entry) => entry.userId === userId)
    .map((entry) => serializeCollection(entry, database, userId))
    .sort((left, right) => right.count - left.count || left.label.localeCompare(right.label));

  const platforms = database.platforms
    .filter((entry) => entry.userId === userId)
    .map((entry) => serializePlatform(entry))
    .sort((left, right) => left.label.localeCompare(right.label));

  const saves = database.saves
    .filter((entry) => entry.userId === userId)
    .sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
    .map((entry) => serializeSave(entry, database, userId));

  const tagCounts = new Map();
  for (const save of saves) {
    if (save.archived) continue;
    for (const tag of save.tags) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
  }
  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 24)
    .map(([tag, count]) => ({ tag, count }));

  return {
    user: sanitizeUser(user),
    collections,
    platforms,
    saves,
    tags: topTags,
    stats: {
      saveCount: saves.filter((save) => !save.archived).length,
      archivedCount: saves.filter((save) => save.archived).length,
      favoriteCount: saves.filter((save) => save.saved && !save.archived).length,
      collectionCount: collections.length,
      connectedPlatformCount: platforms.filter((platform) => platform.connected).length,
      tagCount: tagCounts.size,
    }
  };
}

function serializeCollection(collection, database, userId) {
  const count = database.saves.filter((save) => save.userId === userId && save.collectionId === collection.id && save.archived !== true).length;
  return {
    id: collection.id,
    label: collection.label,
    description: collection.description,
    color: collection.color,
    badge: collection.badge,
    count,
    publicSlug: collection.publicSlug || null,
    createdAt: collection.createdAt,
    updatedAt: collection.updatedAt,
  };
}

function serializePlatform(platform) {
  return {
    id: platform.id,
    label: platform.label,
    shortLabel: platform.shortLabel,
    description: platform.description,
    color: platform.color,
    connected: platform.connected,
    lastSyncedAt: platform.lastSyncedAt,
    createdAt: platform.createdAt,
    updatedAt: platform.updatedAt,
  };
}

function serializeSave(save, database, userId) {
  const platform = database.platforms.find((entry) => entry.userId === userId && entry.id === save.platformId);
  const collection = database.collections.find((entry) => entry.userId === userId && entry.id === save.collectionId);
  return {
    id: save.id,
    title: save.title,
    summary: save.summary,
    note: save.note || "",
    source: save.source,
    url: save.url,
    type: save.type,
    tags: save.tags,
    saved: save.saved,
    archived: save.archived === true,
    createdAt: save.createdAt,
    updatedAt: save.updatedAt,
    platformId: save.platformId,
    platformLabel: platform?.label || save.platformId,
    platformShortLabel: platform?.shortLabel || save.platformId.slice(0, 2).toUpperCase(),
    platformColor: platform?.color || "#E8E6E1",
    collectionId: save.collectionId,
    collectionLabel: collection?.label || "Unsorted",
    collectionColor: collection?.color || "#7C3AED",
  };
}

function publicSave(save, database) {
  const platform = database.platforms.find((entry) => entry.id === save.platformId);
  return {
    id: save.id,
    title: save.title,
    summary: save.summary,
    url: save.url,
    source: save.source,
    tags: save.tags,
    type: save.type,
    createdAt: save.createdAt,
    platformLabel: platform?.label || save.platformId,
    platformColor: platform?.color || "#7C3AED",
  };
}
