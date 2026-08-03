# 03 — `analyze.js`: URL → structured save

When you paste a URL and hit **Analyze**, this file is what turns "some link"
into { title, platform, type, tags, suggested collection, summary }.

It's ~250 lines with zero external dependencies. The design bet: heuristics
are enough for a personal bookmark tool, and a heuristic file you can read
in one sitting beats an ML model you can't debug.

## The pipeline

```
rawUrl
  │
  ▼ normalizeUrl        add "https://" if missing, throw if invalid
  │
  ▼ detectPlatform      hostname → instagram|reddit|substack|medium|
  │                     linkedin|twitter|youtube|(fallback: medium)
  │
  ▼ detectType          platform + path → article|video|reel|carousel|
  │                     thread|post
  │
  ▼ fetchRemoteTitle    3s-timeout HTTP GET, regex out <title>
  │                     empty on failure (blocked, timeout, non-HTML)
  │
  ▼ buildTitleFallback  used if remote fetch produced nothing
  │                     "convert-last-path-segment-to Title Case"
  │
  ▼ extractKeywords     title + path terms, minus stop words, cap 5
  │
  ▼ suggestCollection   score each user collection against a keyword
  │                     table + type-based bonuses, pick highest
  │
  ▼ buildSummary        one-line "Detected a X from Y and suggested Z."
```

## Why not use meta-tag scraping libraries?

`metascraper`, `open-graph-scraper`, etc. work great — and are ~50MB of
dependencies. For a title + reasonable defaults, a `<title>` regex covers
95% of cases. The remaining 5% is real content the user often edits in the
composer anyway.

If you outgrow this, the swap is small: replace `fetchRemoteTitle` and
possibly add a full extractor. Everything downstream doesn't care.

## Platform detection

```js
const PLATFORM_RULES = [
  { id: "instagram", hosts: ["instagram.com"] },
  { id: "reddit",    hosts: ["reddit.com"] },
  … etc
];

function detectPlatform(hostname) {
  const host = hostname.replace(/^www\./, "").toLowerCase();
  for (const rule of PLATFORM_RULES) {
    if (rule.hosts.some((h) => host === h || host.endsWith(`.${h}`))) return rule.id;
  }
  return "medium"; // catch-all
}
```

- Strips `www.` — otherwise `www.reddit.com` wouldn't match `reddit.com`.
- `host.endsWith('.reddit.com')` catches subdomains like `old.reddit.com`.
- The catch-all defaults to `medium` (as "generic article"). Add more
  platforms by extending the array.

## Type inference

Instagram `/reel/` → `reel`, Instagram non-reel → `carousel`. YouTube → `video`.
Reddit / Twitter → `thread`. LinkedIn → `post`. Everything else → `article`.
Rough but useful — the UI badges and reader-view chooses based on this.

## `extractKeywords`

Takes the title and the URL path, splits on non-alphanumerics, drops stop
words and words shorter than 3 chars, deduplicates in insertion order, and
returns up to 5 terms.

The order matters — title terms come first, so they dominate scoring. Path
terms fill in when the title is generic ("Homepage" style).

## `suggestCollection`

Each of the 8 seeded collections has a keyword list in `COLLECTION_KEYWORDS`.
The scorer walks every collection and computes:

- `+2` for each keyword that appears in the extracted title/path keywords
- `+2` for each keyword substring found anywhere in the lowercase title
- `+2` bonus for `Watch Later` when `type === "video"`
- `+1` bonus for `Deep Reads` when `type === "article"`

Highest score wins. Ties break by array order (first-defined wins). If
nothing scores > 0, the first user collection is returned as a safe default.

**Trade-off**: this only knows about the eight seed collections. A user's
custom collection won't get suggestions unless the label matches one of the
seeded keywords. Two ways to extend:

1. Let users edit the keyword list per collection (add a `keywords[]`
   field on collections; walk that here).
2. Learn keywords from what a user drops into each collection over time
   (walk their existing saves' extracted keywords per collection, use
   that as the source instead of the hardcoded map).

Option 1 is the ponytail choice; option 2 is the "add ML later" path.

## `fetchRemoteTitle`

```js
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 3000);
try {
  const response = await fetch(url, { signal: controller.signal, headers: { … } });
  if (!(contentType || "").includes("text/html")) return "";
  return extractTitleFromHtml(await response.text());
} catch { return ""; }
finally { clearTimeout(timeout); }
```

Design choices worth spelling out:

- **3-second timeout**: analyze is user-blocking. If a page is slow we'd
  rather show a synthetic title than freeze the composer.
- **Silent failures**: any error → `""` and the fallback runs. The user
  can still save the link.
- **HTML-only**: some sites serve `application/octet-stream` for PDFs or
  images. We bail out — the regex would return junk.
- **User-Agent**: some hosts (Twitter/X, LinkedIn) 403 unknown UAs. We
  send `HussleBot/1.0` which is honest; if you want fewer blocks, send a
  browser UA.

## Try it

```bash
node -e "
  import('./backend/src/lib/analyze.js').then(async (m) => {
    const result = await m.analyzeSaveInput(
      'https://www.reddit.com/r/personalfinance/comments/xyz/etf-analysis/',
      [{ id: 'c1', label: 'Investing' }, { id: 'c2', label: 'Deep Reads' }]
    );
    console.log(result);
  });
"
```

Expected: `platformId: "reddit"`, `type: "thread"`,
`suggestedCollectionLabel: "Investing"`.
