# 05 — `importexport.js`: Netscape bookmarks + JSON

Every browser exports bookmarks in the same format: Netscape Bookmark HTML
(a spec from 1994 that never died). This file parses that format so users
can import from Chrome, Firefox, Safari, Arc, or a Hussle JSON export.

It also *writes* the same format so exports are portable back into any browser.

## The Netscape format, briefly

```html
<!DOCTYPE NETSCAPE-Bookmark-file-1>
<DL><p>
  <DT><H3>Folder Name</H3>
  <DL><p>
    <DT><A HREF="https://example.com" ADD_DATE="1700000000">Title</A>
    <DT><A HREF="https://example.org">Another</A>
  </DL><p>
</DL><p>
```

Nested `<DL>` = folder tree. `<H3>` opens a folder. `<A HREF="…">` is a
bookmark. `ADD_DATE` (unix seconds) is optional. That's the whole thing.

## The parser

```js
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
    if (folder) { currentFolder = decodeEntities(folder[1].trim()) || currentFolder; continue; }
    const anchor = anchorRegex.exec(chunk);
    if (!anchor) continue;
    …
  }
  return items;
}
```

- **Flat, not nested**: it collapses the folder tree into `{ url, title,
  folder }`. Hussle's collections are flat, so nested folders like
  `Reading > Books > Fiction` would just become `Fiction`. Trade-off:
  simple mental model; you can't losslessly round-trip a deeply nested
  bookmark tree.
- **Regex-based**: no cheerio, no DOM. The format is regular enough that
  a proper HTML parser is overkill.
- **`decodeEntities`**: covers the entities Chrome/Firefox produce
  (`&amp;`, `&quot;`, `&#39;`, `&lt;`, `&gt;`, `&apos;`). Deliberately
  narrow — a general entity decoder would drag in more code than it earns.

## `materializeImport`

```js
export function materializeImport(items, { userId, existingCollections, defaultPlatformId }) {
  const byLabel = new Map(existingCollections.map(c => [c.label.toLowerCase(), c]));
  const created = [];
  const saves = items.map((item) => {
    let collection = byLabel.get((item.folder || "Imported").toLowerCase());
    if (!collection) {
      collection = { id: randomUUID(), userId, label: item.folder, … };
      byLabel.set(collection.label.toLowerCase(), collection);
      created.push(collection);
    }
    return {
      id: randomUUID(),
      userId,
      platformId: detectPlatformId(safeHost(item.url)) || defaultPlatformId,
      collectionId: collection.id,
      title: item.title,
      url: item.url,
      source: safeHost(item.url),
      tags: [],
      saved: false,
      archived: false,
      createdAt: item.createdAt || now,
      updatedAt: now,
    };
  });
  return { saves, createdCollections: created };
}
```

Two things to notice:

- **Case-insensitive folder match**. If your Chrome folder is "Reading" and
  your Hussle collection is "reading", they merge instead of duplicating.
- **Only creates collections the folder needed**. Empty folders don't
  produce empty collections.

## The writer

`buildBookmarksHtml({ collections, saves })` — groups saves by
`collectionId`, emits one `<H3>` per collection, one `<DT><A>` per save.
Runs `escapeHtml` on labels and URLs — otherwise a URL containing `"` would
break the anchor.

Opening the produced file in a browser's bookmarks importer gives you back
the same structure. Round-trip Chrome → Hussle → Chrome works.

## `buildJsonExport` / `parseJsonExport`

Simple pass-throughs. The JSON export bundles user, collections, platforms,
and saves. `parseJsonExport` only pulls `saves` and `collections` — user
identity comes from the *authenticated* user doing the import, not from
whatever is in the file. That's a small but important security decision:
otherwise, importing someone else's export would let you claim their id.

## Extending

- **Preserve nested folders**: track a stack of `<DL>` opens and emit
  `folder: "Reading > Books > Fiction"`. Then flatten in the app UI.
- **Add descriptions**: Chrome doesn't emit them; Firefox does via
  `<DD>` after each `<DT>`. Add another regex.
- **Import Pocket / Instapaper**: Pocket exports Netscape HTML → already
  works. Instapaper exports HTML with `<h1>Folder</h1>` — one regex tweak.
- **Import Raindrop**: they export CSV. Add a `source: "csv"` branch in
  `/api/import` and a small CSV → items function here.

## Self-check

```bash
node backend/src/lib/importexport.js
# → "importexport self-check ok"
```
