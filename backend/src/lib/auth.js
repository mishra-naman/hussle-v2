import { pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

const HASH_ITERATIONS = 310_000;
const KEY_SIZE = 32;
const DIGEST = "sha256";

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = pbkdf2Sync(password, salt, HASH_ITERATIONS, KEY_SIZE, DIGEST).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, storedValue) {
  if (!storedValue || !storedValue.includes(":")) {
    return false;
  }

  const [salt, storedHash] = storedValue.split(":");
  const nextHash = pbkdf2Sync(password, salt, HASH_ITERATIONS, KEY_SIZE, DIGEST).toString("hex");

  const storedBuffer = Buffer.from(storedHash, "hex");
  const nextBuffer = Buffer.from(nextHash, "hex");

  if (storedBuffer.length !== nextBuffer.length) {
    return false;
  }

  return timingSafeEqual(storedBuffer, nextBuffer);
}

export function createSession(userId) {
  const now = new Date().toISOString();

  return {
    id: randomUUID(),
    userId,
    token: randomBytes(32).toString("hex"),
    createdAt: now,
    lastSeenAt: now,
  };
}

export function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}
