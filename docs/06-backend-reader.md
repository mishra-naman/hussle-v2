# 06 — `reader.js`: server-side reader view

Fetches a saved URL, strips the noise, hands back a clean article
(title, byline, description, hero image, paragraphs, word count, reading
time). Server-side because most sites block cross-origin `fetch` from the
browser.

Endpoint: `GET /api/saves/:id/reader`.

## The steps

```
saveId
  │
  ▼ look up save.url                     (server.js)
  │
  ▼ fetch(url) with 6s timeout,          streams the body, bails at 1.5MB
  │  UA "Mozilla/5.0 HussleReader/1.0"
  │
  ▼ strip <script>, <style>, <noscript>  regex, single pass
  │
  ▼ pull metadata                        og:title / <title>
  │                                       og:description / meta[name=description]
  │                                       meta[name=author]
  │                                       og:image (→ absolute URL)
  │
  ▼ pickBestBlock                        <article> if it has ≥2 <p>
  │                                       else <main> if it has ≥2 <p>
  │                                       else the <div> with most <p>s
  │
  ▼ extractParagraphs                    every <p> in that block,
  │                                       strip inner tags, keep only ones ≥40 chars
  │
  ▼ wordCount, readingMinutes            words / 220 rounded up
```

## Design choices

- **6s timeout, 1.5MB cap.** Reader is user-blocking, and some SPA sites
  ship 20MB of HTML/JS. Capping keeps the endpoint fast and the process
  memory bounded.
- **No headless browser.** Puppeteer / Playwright would give you full
  JS-rendered content but cost 500MB of dependencies and 2s of latency.
  For blog posts, newsletters, and most articles, static HTML has the
  content in it.
- **Regex over DOM.** Same story as the analyzer — we're not building a
  browser, just picking out well-known tags.
- **Meta-tag first, then body.** OG tags are hand-crafted by the site;
  they're the ground truth for title/description when they exist.

## `pickBestBlock` heuristic

```js
function pickBestBlock(html) {
  const article = matchOne(html, /<article[\s\S]*?<\/article>/i);
  if (article && countParagraphs(article) >= 2) return article;
  const main = matchOne(html, /<main[\s\S]*?<\/main>/i);
  if (main && countParagraphs(main) >= 2) return main;
  // Fall back to the div with the most <p> tags.
  let best = ""; let bestCount = 1;
  for (const match of [...html.matchAll(/<div[\s\S]*?<\/div>/gi)].slice(0, 400)) {
    const count = countParagraphs(match[0]);
    if (count > bestCount) { bestCount = count; best = match[0]; }
  }
  return best || html;
}
```

- **`<article>` and `<main>` win first.** Semantic HTML is the correct
  signal.
- **Otherwise, the div with the most paragraphs.** This is the same trick
  arc90's original Readability used (before Mozilla forked it). Content
  clusters where paragraphs cluster.
- **Cap at 400 divs.** A wildly nested SPA might have thousands of divs;
  we don't need to score all of them.
- **Ceiling ≥ 2 paragraphs**: prevents `<article>` shells that only
  contain a nav or a callout box from being chosen.

```
ponytail: hand-rolled extraction. Swap for @mozilla/readability the first
          time a user complaint says "the reader view missed the article."
          The public shape (parseReader → { title, paragraphs, … }) stays
          the same, so callers don't change.
```

## `extractParagraphs`

```js
return matches
  .map(m => decode(m[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()))
  .filter(text => text.length >= 40);
```

- **Strip inner HTML** — otherwise link text and emphasis leave stray
  `<a>` / `<em>` fragments.
- **Drop paragraphs under 40 chars** — that's usually captions,
  "Advertisement", copyright notices, or empty `<p>` tags.

## Reading time

```js
const words = paragraphs.join(" ").split(/\s+/).filter(Boolean).length;
const readingMinutes = Math.max(1, Math.round(words / 220));
```

- **220 WPM** is the median silent-reading speed for adults on-screen.
- **Floor at 1 minute** so we never say "0 min read".

## Extending

- **Cache extractions**: store in a new `readerCache[]` table keyed by URL
  hash + last-modified. Skip refetching for a few hours.
- **Extract images inline**: today only the OG image is returned; you
  could scan for `<img>` inside the picked block and include their src +
  alt.
- **Handle paywalls**: some sites serve full content to bots via
  `Googlebot` UA. Ethics aside, if you want to match Instapaper's
  behavior, ship an opt-in UA per-user.

## Self-check

```bash
node backend/src/lib/reader.js
# → "reader self-check ok"
```

## Try it against a live URL

```bash
# First save something
TOKEN=$(…)
SAVE_ID=$(curl -s -X POST http://localhost:4000/api/saves \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"title":"Wiki","url":"https://en.wikipedia.org/wiki/Node.js"}' | jq -r .id)

# Then read it
curl -s "http://localhost:4000/api/saves/$SAVE_ID/reader" \
  -H "Authorization: Bearer $TOKEN" | jq '{ title, wordCount, readingMinutes, paragraphs: .paragraphs[0:2] }'
```
