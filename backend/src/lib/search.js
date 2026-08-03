// Tiny scored full-text search over saves. No index; fine up to ~10k saves.
// ponytail: linear scan, swap for lunr/fuse if corpus > 10k.

const STOP = new Set(["the","and","for","with","from","that","this","your","have","just","into","about","been","they"]);

function tokens(value) {
  return `${value || ""}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1 && !STOP.has(word));
}

function scoreSave(save, queryTokens) {
  if (queryTokens.length === 0) return 0;
  const title = tokens(save.title);
  const summary = tokens(save.summary);
  const tagBag = (save.tags || []).map((tag) => tag.toLowerCase());
  const source = tokens(save.source);

  let score = 0;
  for (const term of queryTokens) {
    if (title.includes(term)) score += 5;
    if (tagBag.includes(term)) score += 4;
    if (summary.includes(term)) score += 2;
    if (source.includes(term)) score += 1;
    // fuzzy prefix bonus
    if (title.some((word) => word.startsWith(term))) score += 1;
  }
  return score;
}

export function searchSaves(saves, query, { limit = 50 } = {}) {
  const queryTokens = tokens(query);
  if (queryTokens.length === 0) return [];

  return saves
    .map((save) => ({ save, score: scoreSave(save, queryTokens) }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score
      || new Date(right.save.createdAt).getTime() - new Date(left.save.createdAt).getTime())
    .slice(0, limit)
    .map((entry) => ({ ...entry.save, _score: entry.score }));
}

// self-check
import { pathToFileURL as _pathToFileURL_s } from "node:url";
if (process.argv[1] && import.meta.url === _pathToFileURL_s(process.argv[1]).href) {
  const sample = [
    { id: "1", title: "React hooks guide", summary: "how useState works", tags: ["react","hooks"], source: "medium", createdAt: "2025-01-01" },
    { id: "2", title: "Roman history video", summary: "empire fall", tags: ["history"], source: "youtube", createdAt: "2025-01-02" },
    { id: "3", title: "Nothing to see", summary: "", tags: [], source: "", createdAt: "2025-01-03" },
  ];
  const results = searchSaves(sample, "react hooks");
  console.assert(results.length === 1 && results[0].id === "1", "search should find React save");
  const empty = searchSaves(sample, "");
  console.assert(empty.length === 0, "empty query returns []");
  console.log("search self-check ok");
}
