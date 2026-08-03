// Thin fetch client for the Hussle backend. Keeps the token in a closure and
// exposes one function per endpoint. ponytail: no axios, no react-query — the
// backend is small enough that manual invalidation via App re-fetch is fine.

const DEFAULT_BASE = "http://localhost:4000";
const BASE_URL = import.meta.env.VITE_API_URL || DEFAULT_BASE;

async function request(path, { method = "GET", body, token, headers = {} } = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : await response.text();
  if (!response.ok) {
    const message = typeof payload === "object" ? payload.message : payload;
    throw new Error(message || `Request failed with ${response.status}`);
  }
  return payload;
}

export const API_BASE_URL = BASE_URL;

export const api = {
  register: (payload) => request("/api/auth/register", { method: "POST", body: payload }),
  login: (payload) => request("/api/auth/login", { method: "POST", body: payload }),
  logout: (token) => request("/api/auth/logout", { method: "POST", token }),
  bootstrap: (token) => request("/api/bootstrap", { token }),
  search: (token, q) => request(`/api/search?q=${encodeURIComponent(q)}`, { token }),
  analyze: (token, url) => request("/api/saves/analyze", { method: "POST", token, body: { url } }),
  createSave: (token, body) => request("/api/saves", { method: "POST", token, body }),
  updateSave: (token, id, body) => request(`/api/saves/${id}`, { method: "PATCH", token, body }),
  deleteSave: (token, id) => request(`/api/saves/${id}`, { method: "DELETE", token }),
  reader: (token, id) => request(`/api/saves/${id}/reader`, { token }),
  createCollection: (token, body) => request("/api/collections", { method: "POST", token, body }),
  deleteCollection: (token, id) => request(`/api/collections/${id}`, { method: "DELETE", token }),
  shareCollection: (token, id, enabled) => request(`/api/collections/${id}/share`, { method: "POST", token, body: { enabled } }),
  updatePlatform: (token, id, body) => request(`/api/platforms/${id}`, { method: "PATCH", token, body }),
  importContent: (token, source, content) => request("/api/import", { method: "POST", token, body: { source, content } }),
  exportUrl: (token, format = "json") => `${BASE_URL}/api/export?format=${format}&_=${encodeURIComponent(token)}`,
};

// For an authenticated download link we still need to attach the header, so
// callers should use fetchExport() and download the blob instead of relying on
// the URL alone.
export async function fetchExport(token, format = "json") {
  const response = await fetch(`${BASE_URL}/api/export?format=${format}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error("Export failed.");
  const blob = await response.blob();
  const filename = format === "html" ? "hussle-bookmarks.html" : "hussle-export.json";
  return { blob, filename };
}

export function publicCollectionUrl(slug) {
  // Hash routing keeps this working on any static host without a rewrite rule.
  return `${window.location.origin}/#/c/${slug}`;
}

export async function fetchPublicCollection(slug) {
  const response = await fetch(`${BASE_URL}/api/public/collections/${slug}`);
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || "Not found.");
  }
  return response.json();
}
