import { randomUUID } from "node:crypto";

export const COLLECTION_TEMPLATES = [
  { label: "Startup Ideas", description: "Ideas, strategy, and growth notes.", color: "#7C3AED", badge: "UP" },
  { label: "Design Inspo", description: "Interfaces, visual references, and UX ideas.", color: "#DB2777", badge: "DS" },
  { label: "Fitness", description: "Training routines and wellness content.", color: "#059669", badge: "FT" },
  { label: "Investing", description: "Markets, personal finance, and investing notes.", color: "#D97706", badge: "IV" },
  { label: "Deep Reads", description: "Long-form articles and essays worth revisiting.", color: "#2563EB", badge: "RD" },
  { label: "Recipes", description: "Meals and kitchen shortcuts.", color: "#DC2626", badge: "RC" },
  { label: "Dev Tools", description: "Developer tools, AI, and productivity links.", color: "#0891B2", badge: "DT" },
  { label: "Watch Later", description: "Videos and content queued for later.", color: "#6D28D9", badge: "WL" }
];

export const PLATFORM_TEMPLATES = [
  { id: "instagram", label: "Instagram", shortLabel: "IG", color: "#E1306C", description: "Reels and carousels", connected: true },
  { id: "reddit", label: "Reddit", shortLabel: "RD", color: "#FF4500", description: "Threads and communities", connected: true },
  { id: "substack", label: "Substack", shortLabel: "SB", color: "#FF6719", description: "Newsletters and essays", connected: true },
  { id: "medium", label: "Medium", shortLabel: "MD", color: "#00AB6C", description: "Articles and ideas", connected: true },
  { id: "linkedin", label: "LinkedIn", shortLabel: "LI", color: "#0077B5", description: "Professional posts", connected: false },
  { id: "twitter", label: "Twitter/X", shortLabel: "X", color: "#F9FAFB", description: "Short-form threads", connected: false },
  { id: "youtube", label: "YouTube", shortLabel: "YT", color: "#FF0000", description: "Video saves", connected: false }
];

const STARTER_SAVES = [
  {
    platformId: "instagram",
    type: "reel",
    collectionLabel: "Fitness",
    title: "5-minute morning mobility flow for desk workers",
    source: "@movement.lab",
    url: "https://www.instagram.com/p/example-mobility-flow/",
    summary: "A fast warm-up routine focused on hips, shoulders, and spine mobility.",
    tags: ["mobility", "routine", "morning"],
    saved: true,
    hoursAgo: 2
  },
  {
    platformId: "substack",
    type: "article",
    collectionLabel: "Startup Ideas",
    title: "The quiet playbook of companies that never raised VC",
    source: "Lenny's Newsletter",
    url: "https://example.substack.com/p/never-raised-vc",
    summary: "Case studies on profitable businesses that grew without venture funding.",
    tags: ["bootstrapping", "growth", "strategy"],
    saved: true,
    hoursAgo: 5
  },
  {
    platformId: "reddit",
    type: "thread",
    collectionLabel: "Investing",
    title: "I analyzed every ETF launched in the last decade",
    source: "r/personalfinance",
    url: "https://www.reddit.com/r/personalfinance/comments/example-etf-study/",
    summary: "A data-heavy thread comparing survival rates and performance patterns across ETFs.",
    tags: ["etf", "analysis", "data"],
    saved: false,
    hoursAgo: 24
  },
  {
    platformId: "medium",
    type: "article",
    collectionLabel: "Design Inspo",
    title: "Why the best interfaces are invisible",
    source: "UX Collective",
    url: "https://medium.com/@uxcollective/invisible-interfaces",
    summary: "A product design essay on reducing friction until the interface fades into the task.",
    tags: ["ux", "product", "philosophy"],
    saved: true,
    hoursAgo: 48
  },
  {
    platformId: "youtube",
    type: "video",
    collectionLabel: "Watch Later",
    title: "The history of the Roman Empire in 20 minutes",
    source: "Toldinstone",
    url: "https://www.youtube.com/watch?v=example-roman-empire",
    summary: "A concise lecture-style video covering the arc of the Roman Empire.",
    tags: ["history", "education", "rome"],
    saved: false,
    hoursAgo: 72
  },
  {
    platformId: "linkedin",
    type: "post",
    collectionLabel: "Startup Ideas",
    title: "We hit $1M ARR with zero paid ads",
    source: "Sahil Bloom",
    url: "https://www.linkedin.com/posts/example-zero-paid-ads",
    summary: "A startup growth breakdown focused on distribution, community, and consistency.",
    tags: ["saas", "growth", "organic"],
    saved: true,
    hoursAgo: 96
  },
  {
    platformId: "instagram",
    type: "carousel",
    collectionLabel: "Design Inspo",
    title: "10 Figma shortcuts that speed up product design",
    source: "@design.bytes",
    url: "https://www.instagram.com/p/example-figma-shortcuts/",
    summary: "A quick visual guide to workflow shortcuts that make repetitive tasks easier.",
    tags: ["figma", "shortcuts", "productivity"],
    saved: false,
    hoursAgo: 120
  },
  {
    platformId: "twitter",
    type: "thread",
    collectionLabel: "Dev Tools",
    title: "AI tools I use daily as a solo developer",
    source: "@swyx",
    url: "https://x.com/swyx/status/example-ai-tools",
    summary: "A practical thread with tools that held up after regular use.",
    tags: ["ai", "tools", "dev"],
    saved: true,
    hoursAgo: 168
  }
];

export function createCollections(userId) {
  const now = new Date().toISOString();

  return COLLECTION_TEMPLATES.map((template) => ({
    id: randomUUID(),
    userId,
    label: template.label,
    description: template.description,
    color: template.color,
    badge: template.badge,
    publicSlug: null,
    createdAt: now,
    updatedAt: now
  }));
}

export function createPlatforms(userId) {
  const now = new Date().toISOString();

  return PLATFORM_TEMPLATES.map((template) => ({
    id: template.id,
    userId,
    label: template.label,
    shortLabel: template.shortLabel,
    color: template.color,
    description: template.description,
    connected: template.connected,
    lastSyncedAt: template.connected ? now : null,
    createdAt: now,
    updatedAt: now
  }));
}

export function createStarterSaves(userId, collections) {
  const collectionIdByLabel = Object.fromEntries(collections.map((collection) => [collection.label, collection.id]));
  const nowMs = Date.now();

  return STARTER_SAVES.map((save) => {
    const createdAt = new Date(nowMs - save.hoursAgo * 60 * 60 * 1000).toISOString();

    return {
      id: randomUUID(),
      userId,
      platformId: save.platformId,
      type: save.type,
      collectionId: collectionIdByLabel[save.collectionLabel],
      title: save.title,
      source: save.source,
      url: save.url,
      summary: save.summary,
      tags: save.tags,
      saved: save.saved,
      archived: false,
      note: "",
      createdAt,
      updatedAt: createdAt
    };
  });
}

export function createDemoAccount(passwordHash) {
  const now = new Date().toISOString();
  const userId = randomUUID();
  const user = {
    id: userId,
    name: "Demo User",
    email: "demo@hussle.app",
    passwordHash,
    createdAt: now
  };

  const collections = createCollections(userId);
  const platforms = createPlatforms(userId);
  const saves = createStarterSaves(userId, collections);

  return {
    user,
    collections,
    platforms,
    saves
  };
}
