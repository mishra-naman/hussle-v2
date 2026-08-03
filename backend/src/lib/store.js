import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const STORAGE_DIR = join(CURRENT_DIR, "..", "..", "storage");
const DATABASE_PATH = join(STORAGE_DIR, "db.json");

const EMPTY_DATABASE = {
  users: [],
  sessions: [],
  platforms: [],
  collections: [],
  saves: [],
};

function ensureStorageDirectory() {
  if (!existsSync(STORAGE_DIR)) {
    mkdirSync(STORAGE_DIR, { recursive: true });
  }
}

export function ensureDatabaseFile() {
  ensureStorageDirectory();

  if (!existsSync(DATABASE_PATH)) {
    writeFileSync(DATABASE_PATH, JSON.stringify(EMPTY_DATABASE, null, 2), "utf8");
  }
}

export function readDatabase() {
  ensureDatabaseFile();

  try {
    const content = readFileSync(DATABASE_PATH, "utf8");
    const parsed = JSON.parse(content);

    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      platforms: Array.isArray(parsed.platforms) ? parsed.platforms : [],
      collections: Array.isArray(parsed.collections) ? parsed.collections : [],
      saves: Array.isArray(parsed.saves) ? parsed.saves : [],
    };
  } catch {
    return structuredClone(EMPTY_DATABASE);
  }
}

export function writeDatabase(database) {
  ensureStorageDirectory();
  writeFileSync(DATABASE_PATH, JSON.stringify(database, null, 2), "utf8");
}

export function getDatabasePath() {
  return DATABASE_PATH;
}
