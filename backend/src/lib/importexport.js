import { randomUUID } from "node:crypto";

// Parse Netscape Bookmarks HTML (what Chrome/Firefox/Safari all export).
// Regex is enough — we only want the <A HREF="...">Title</A> lines grouped by
// preceding <H3>Folder</H3>. ponytail: no cheerio dependency.
export function parseBookmarksHtml(html) {
  const items = [];
  let currentFolder = "Imported";
  const lineRegex = /<(H3|DT)[^>]*>([\s\S]*?)(?=<DT|<H3|<\/DL>|$)/gi;
  const anchorRegex = /<A[^>]*HREF="([^"]+)"[^>]*>([\s\S]*?)<\/A>/i;
  const folderRegex = /<H3[^>]*>([\s\S]*?)<\/H3>/i;
  const addDateRegex = /ADD_DATE="(\d+)"/i;

  for (const match of html.matchAll(lineRegex)) {
    const chunk = match[0];
    const folder = folderRegex.exec(chunk);
    if (folder) {
      currentFolder = decodeEntities(folder[1].trim()) || currentFolder;
      continue;
    }
    const anchor = anchorRegex.exec(chunk);
    if (!anchor) continue;
    const url = anchor[1];
    if (!/^https?:\/\//i.test(url)) continue;
    const title = decodeEntities(anchor[2].replace(/<[^>]+>/g, "").trim()) || url;
    const addDate = addDateRegex.exec(chunk);
    const createdAt = addDate
      ? new Date(Number(addDate[1]) * 1000).toISOString()
      : new Date().toISOString();
    items.push({ url, title, folder: currentFolder, createdAt });
  }
  return items;
}

// Parse Hussle JSON export back into saves shape.
export function parseJsonExport(payload) {
  if (!payload || !Array.isArray(payload.saves)) return { saves: [], collections: [] };
  return {
    saves: payload.saves,
    collections: Array.isArray(payload.collections) ? payload.collections : [],
  };
}

// Turn parsed items into DB-shaped saves + collections for a user. Reuses
// existing collections by label match, creates new ones for unknown folders.
export function materializeImport(items, { userId, existingCollections, defaultPlatformId }) {
  const collectionsByLabel = new Map(existingCollections.map((entry) => [entry.label.toLowerCase(), entry]));
  const createdCollections = [];
  const now = new Date().toISOString();
  const palette = ["#7C3AED","#DB2777","#059669","#D97706","#2563EB","#0891B2","#DC2626","#6D28D9"];

  const saves = items.map((item, index) => {
    let collection = collectionsByLabel.get((item.folder || "Imported").toLowerCase());
    if (!collection) {
      collection = {
        id: randomUUID(),
        userId,
        label: item.folder || "Imported",
        description: "Imported from bookmarks",
        color: palette[(existingCollections.length + createdCollections.length) % palette.length],
        badge: (item.folder || "IM").replace(/[^A-Za-z]/g, "").slice(0, 2).toUpperCase() || "IM",
        createdAt: now,
        updatedAt: now,
      };
      collectionsByLabel.set(collection.label.toLowerCase(), collection);
      createdCollections.push(collection);
    }
    const host = safeHost(item.url);
    return {
      id: randomUUID(),
      userId,
      platformId: detectPlatformId(host) || defaultPlatformId,
      type: "article",
      collectionId: collection.id,
      title: item.title,
      source: host,
      url: item.url,
      summary: "",
      tags: [],
      saved: false,
      archived: false,
      createdAt: item.createdAt || now,
      updatedAt: now,
    };
  });

  return { saves, createdCollections };
}

export function buildJsonExport({ user, collections, platforms, saves }) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: { id: user.id, name: user.name, email: user.email },
    collections,
    platforms,
    saves,
  };
}

// Build a Netscape Bookmarks HTML file grouped by collection label.
export function buildBookmarksHtml({ collections, saves }) {
  const byCollection = new Map();
  for (const save of saves) {
    if (!save.url) continue;
    const list = byCollection.get(save.collectionId) || [];
    list.push(save);
    byCollection.set(save.collectionId, list);
  }

  const parts = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    "<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">",
    "<TITLE>Hussle export</TITLE>",
    "<H1>Hussle</H1>",
    "<DL><p>",
  ];
  for (const collection of collections) {
    const list = byCollection.get(collection.id) || [];
    if (list.length === 0) continue;
    parts.push(`<DT><H3>${escapeHtml(collection.label)}</H3>`);
    parts.push("<DL><p>");
    for (const save of list) {
      const ts = Math.floor(new Date(save.createdAt).getTime() / 1000);
      parts.push(`<DT><A HREF="${escapeHtml(save.url)}" ADD_DATE="${ts}">${escapeHtml(save.title)}</A>`);
    }
    parts.push("</DL><p>");
  }
  parts.push("</DL><p>");
  return parts.join("\n");
}

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function escapeHtml(value) {
  return `${value || ""}`
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function safeHost(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); }
  catch { return ""; }
}

function detectPlatformId(host) {
  if (!host) return null;
  if (host.includes("instagram.com")) return "instagram";
  if (host.includes("reddit.com")) return "reddit";
  if (host.includes("substack.com")) return "substack";
  if (host.includes("medium.com")) return "medium";
  if (host.includes("linkedin.com")) return "linkedin";
  if (host.includes("twitter.com") || host === "x.com") return "twitter";
  if (host.includes("youtube.com") || host === "youtu.be") return "youtube";
  return null;
}

// self-check
import { pathToFileURL as _pathToFileURL_ie } from "node:url";
if (process.argv[1] && import.meta.url === _pathToFileURL_ie(process.argv[1]).href) {
  const sampleHtml = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
<DT><H3>Reading</H3>
<DL><p>
<DT><A HREF="https://example.com/a" ADD_DATE="1700000000">Example A</A>
<DT><A HREF="https://example.com/b">Example B</A>
</DL><p>
</DL><p>`;
  const items = parseBookmarksHtml(sampleHtml);
  console.assert(items.length === 2, "should parse 2 bookmarks");
  console.assert(items[0].folder === "Reading", "folder should be Reading");
  const html = buildBookmarksHtml({
    collections: [{ id: "c1", label: "Reading" }],
    saves: [{ id: "s1", url: "https://x.com", title: "X", collectionId: "c1", createdAt: "2025-01-01" }],
  });
  console.assert(html.includes("Reading") && html.includes("https://x.com"), "html export should contain data");
  console.log("importexport self-check ok");
}
