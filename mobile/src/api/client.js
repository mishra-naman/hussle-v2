import { Platform } from "react-native";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === "android" ? "http://10.0.2.2:4000" : "http://127.0.0.1:4000");

async function request(path, options = {}) {
  const { body, method = "GET", token } = options;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {})
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || "Request failed.");
  }

  return payload;
}

export const api = {
  register(credentials)      { return request("/api/auth/register", { method: "POST", body: credentials }); },
  login(credentials)         { return request("/api/auth/login",    { method: "POST", body: credentials }); },
  logout(token)              { return request("/api/auth/logout",   { method: "POST", token }); },
  bootstrap(token)           { return request("/api/bootstrap",     { token }); },
  search(token, q)           { return request(`/api/search?q=${encodeURIComponent(q)}`, { token }); },
  analyzeSave(token, url)    { return request("/api/saves/analyze", { method: "POST", token, body: { url } }); },
  reader(token, id)          { return request(`/api/saves/${id}/reader`, { token }); },
  createSave(token, payload) { return request("/api/saves",         { method: "POST",   token, body: payload }); },
  updateSave(token, id, p)   { return request(`/api/saves/${id}`,   { method: "PATCH",  token, body: p }); },
  deleteSave(token, id)      { return request(`/api/saves/${id}`,   { method: "DELETE", token }); },
  createCollection(token, p) { return request("/api/collections",   { method: "POST",   token, body: p }); },
  deleteCollection(token, id){ return request(`/api/collections/${id}`, { method: "DELETE", token }); },
  shareCollection(token, id, enabled) {
    return request(`/api/collections/${id}/share`, { method: "POST", token, body: { enabled } });
  },
  updatePlatform(token, id, p) { return request(`/api/platforms/${id}`, { method: "PATCH", token, body: p }); },
  // Import: paste JSON export text (file picker would need an extra dep).
  importJson(token, jsonText) {
    return request("/api/import", { method: "POST", token, body: { source: "json", content: jsonText } });
  },
};

// Build a public collection URL — points at the web app for sharing.
export function publicCollectionUrl(slug) {
  const webBase = process.env.EXPO_PUBLIC_WEB_URL || "https://hussle.app";
  return `${webBase}/#/c/${slug}`;
}
