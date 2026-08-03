const PLATFORM_RULES = [
  { id: "instagram", hosts: ["instagram.com"] },
  { id: "reddit", hosts: ["reddit.com"] },
  { id: "substack", hosts: ["substack.com"] },
  { id: "medium", hosts: ["medium.com"] },
  { id: "linkedin", hosts: ["linkedin.com"] },
  { id: "twitter", hosts: ["x.com", "twitter.com"] },
  { id: "youtube", hosts: ["youtube.com", "youtu.be"] }
];

const STOP_WORDS = new Set([
  "about",
  "after",
  "against",
  "been",
  "being",
  "from",
  "have",
  "into",
  "just",
  "more",
  "that",
  "their",
  "there",
  "these",
  "they",
  "this",
  "with",
  "your"
]);

const COLLECTION_KEYWORDS = {
  "Startup Ideas": ["startup", "saas", "growth", "founder", "business", "arr", "product"],
  "Design Inspo": ["design", "interface", "ux", "ui", "figma", "visual", "brand"],
  Fitness: ["fitness", "mobility", "workout", "health", "training", "gym", "routine"],
  Investing: ["investing", "finance", "market", "stocks", "etf", "money", "wealth"],
  "Deep Reads": ["essay", "article", "read", "longform", "guide", "playbook", "newsletter"],
  Recipes: ["recipe", "cook", "meal", "food", "kitchen", "bake"],
  "Dev Tools": ["developer", "coding", "code", "ai", "tool", "react", "javascript", "software"],
  "Watch Later": ["video", "watch", "talk", "youtube", "clip", "podcast"]
};

function decodeHtmlEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function extractTitleFromHtml(html) {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match) {
    return "";
  }

  return decodeHtmlEntities(match[1].replace(/\s+/g, " ").trim());
}

function toTitleCase(text) {
  return text
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildTitleFallback(urlObject) {
  const lastSegment = urlObject.pathname
    .split("/")
    .filter(Boolean)
    .at(-1);

  if (lastSegment) {
    return toTitleCase(lastSegment.replace(/[-_]+/g, " "));
  }

  return `Saved from ${urlObject.hostname.replace(/^www\./, "")}`;
}

function normalizeUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Error("Please paste a full URL.");
  }

  const candidate = rawUrl.trim();
  const withProtocol = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  return new URL(withProtocol);
}

function detectPlatform(hostname) {
  const normalizedHost = hostname.replace(/^www\./, "").toLowerCase();

  for (const rule of PLATFORM_RULES) {
    if (rule.hosts.some((host) => normalizedHost === host || normalizedHost.endsWith(`.${host}`))) {
      return rule.id;
    }
  }

  return "medium";
}

function detectType(platformId, pathname) {
  const path = pathname.toLowerCase();

  if (platformId === "youtube") {
    return "video";
  }

  if (platformId === "instagram") {
    if (path.includes("/reel/")) {
      return "reel";
    }

    return "carousel";
  }

  if (platformId === "reddit" || platformId === "twitter") {
    return "thread";
  }

  if (platformId === "linkedin") {
    return "post";
  }

  return "article";
}

function extractKeywords(title, urlObject) {
  const pathTerms = urlObject.pathname
    .split(/[\/_-]+/)
    .filter((part) => /^[a-z0-9]{3,}$/i.test(part))
    .map((part) => part.toLowerCase());

  const titleTerms = title
    .split(/[^a-z0-9]+/i)
    .filter((part) => /^[a-z0-9]{3,}$/i.test(part))
    .map((part) => part.toLowerCase());

  const values = [];
  const seen = new Set();

  for (const part of [...titleTerms, ...pathTerms]) {
    if (STOP_WORDS.has(part) || seen.has(part)) {
      continue;
    }

    seen.add(part);
    values.push(part);

    if (values.length >= 5) {
      break;
    }
  }

  return values;
}

function suggestCollection(collections, keywords, title, type) {
  const keywordSet = new Set(keywords);
  const lowerTitle = title.toLowerCase();
  let bestCollection = collections[0] ?? null;
  let bestScore = -1;

  for (const collection of collections) {
    const candidates = COLLECTION_KEYWORDS[collection.label] ?? [];
    let score = 0;

    for (const candidate of candidates) {
      if (keywordSet.has(candidate) || lowerTitle.includes(candidate)) {
        score += 2;
      }
    }

    if (collection.label === "Watch Later" && type === "video") {
      score += 2;
    }

    if (collection.label === "Deep Reads" && type === "article") {
      score += 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCollection = collection;
    }
  }

  return bestCollection;
}

async function fetchRemoteTitle(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        "user-agent": "HussleBot/1.0 (+https://hussle.local)",
        accept: "text/html,application/xhtml+xml"
      }
    });

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return "";
    }

    const html = await response.text();
    return extractTitleFromHtml(html);
  } catch {
    return "";
  } finally {
    clearTimeout(timeout);
  }
}

function buildSummary(platformId, type, collectionLabel) {
  return `Detected a ${type} from ${platformId} and suggested saving it under ${collectionLabel}.`;
}

export async function analyzeSaveInput(rawUrl, collections) {
  const urlObject = normalizeUrl(rawUrl);
  const platformId = detectPlatform(urlObject.hostname);
  const type = detectType(platformId, urlObject.pathname);
  const remoteTitle = await fetchRemoteTitle(urlObject.toString());
  const title = remoteTitle || buildTitleFallback(urlObject);
  const keywords = extractKeywords(title, urlObject);
  const suggestedCollection = suggestCollection(collections, keywords, title, type);
  const tags = keywords.slice(0, 3);
  const source = urlObject.hostname.replace(/^www\./, "");

  return {
    url: urlObject.toString(),
    title,
    type,
    platformId,
    source,
    suggestedCollectionId: suggestedCollection?.id ?? null,
    suggestedCollectionLabel: suggestedCollection?.label ?? null,
    suggestedTags: tags,
    summary: buildSummary(platformId, type, suggestedCollection?.label ?? "a collection")
  };
}
