// Minimal reader-view extractor. Fetches the URL server-side (no CORS to fight
// on the client) and pulls out title, meta description, byline, and a rough
// text body from <article> / <main> / largest <p>-dense block.
// ponytail: regex extraction — swap for @mozilla/readability if quality
// complaints arrive.

const FETCH_TIMEOUT_MS = 6000;
const MAX_BYTES = 1_500_000;

export async function extractReader(url) {
  const target = new URL(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let html = "";
  try {
    const response = await fetch(target, {
      signal: controller.signal,
      headers: {
        "user-agent": "Mozilla/5.0 HussleReader/1.0",
        accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
    if (!response.ok) throw new Error(`Upstream returned ${response.status}`);
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) throw new Error("Not an HTML page");
    const reader = response.body?.getReader();
    if (!reader) {
      html = await response.text();
    } else {
      const decoder = new TextDecoder();
      let received = 0;
      const chunks = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        chunks.push(decoder.decode(value, { stream: true }));
        if (received >= MAX_BYTES) break;
      }
      html = chunks.join("");
    }
  } finally {
    clearTimeout(timer);
  }

  return parseReader(html, target);
}

export function parseReader(html, urlObject) {
  const cleanHtml = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");

  const title = decode(matchOne(cleanHtml, /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)
    || matchOne(cleanHtml, /<title[^>]*>([\s\S]*?)<\/title>/i)
    || "Reader view");

  const description = decode(matchOne(cleanHtml, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)
    || matchOne(cleanHtml, /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)
    || "");

  const byline = decode(matchOne(cleanHtml, /<meta[^>]+name=["']author["'][^>]+content=["']([^"']+)["']/i) || "");

  const image = matchOne(cleanHtml, /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) || "";
  const absoluteImage = image ? tryAbsolute(image, urlObject) : "";

  const bodyHtml = pickBestBlock(cleanHtml);
  const paragraphs = extractParagraphs(bodyHtml);
  const words = paragraphs.join(" ").split(/\s+/).filter(Boolean).length;
  const readingMinutes = Math.max(1, Math.round(words / 220));

  return {
    url: urlObject.toString(),
    title,
    description,
    byline,
    image: absoluteImage,
    paragraphs,
    wordCount: words,
    readingMinutes,
    host: urlObject.hostname.replace(/^www\./, ""),
  };
}

function pickBestBlock(html) {
  const article = matchOne(html, /<article[\s\S]*?<\/article>/i);
  if (article && countParagraphs(article) >= 2) return article;
  const main = matchOne(html, /<main[\s\S]*?<\/main>/i);
  if (main && countParagraphs(main) >= 2) return main;
  // Fall back to whichever <div> contains the most <p> tags.
  const candidates = [...html.matchAll(/<div[\s\S]*?<\/div>/gi)];
  let best = "";
  let bestCount = 1;
  for (const match of candidates.slice(0, 400)) {
    const count = countParagraphs(match[0]);
    if (count > bestCount) {
      bestCount = count;
      best = match[0];
    }
  }
  return best || html;
}

function countParagraphs(html) {
  return (html.match(/<p[\s>]/gi) || []).length;
}

function extractParagraphs(html) {
  const matches = [...html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)];
  return matches
    .map((match) => decode(match[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()))
    .filter((text) => text.length >= 40);
}

function decode(value) {
  return `${value || ""}`
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .trim();
}

function matchOne(html, regex) {
  const match = regex.exec(html);
  return match ? match[1] : "";
}

function tryAbsolute(value, urlObject) {
  try { return new URL(value, urlObject).toString(); } catch { return ""; }
}

// self-check
import { pathToFileURL as _pathToFileURL_r } from "node:url";
if (process.argv[1] && import.meta.url === _pathToFileURL_r(process.argv[1]).href) {
  const html = `<html><head><title>Test Title</title><meta name="description" content="Hi"></head>
    <body><article>
      <p>${"word ".repeat(50)}</p>
      <p>${"another ".repeat(50)}</p>
    </article></body></html>`;
  const result = parseReader(html, new URL("https://example.com/x"));
  console.assert(result.title === "Test Title", "should parse title");
  console.assert(result.paragraphs.length === 2, "should find two paragraphs");
  console.assert(result.wordCount > 0 && result.readingMinutes >= 1, "should compute reading time");
  console.log("reader self-check ok");
}
