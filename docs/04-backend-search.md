# 04 — `search.js`: scored full-text search

Small enough to read in one sitting. Runs a full-text scan over every save,
scores each hit, sorts, returns the top 50.

## The algorithm

```js
function scoreSave(save, queryTokens) {
  const title   = tokens(save.title);
  const summary = tokens(save.summary);
  const tagBag  = save.tags.map(t => t.toLowerCase());
  const source  = tokens(save.source);
  let score = 0;
  for (const term of queryTokens) {
    if (title.includes(term))   score += 5;   // strongest signal
    if (tagBag.includes(term))  score += 4;   // user-picked tags
    if (summary.includes(term)) score += 2;
    if (source.includes(term))  score += 1;
    if (title.some(w => w.startsWith(term))) score += 1; // prefix bonus
  }
  return score;
}
```

- **Weights are ordered by user intent**. If you tag something "react",
  you probably want it returned for "react" — that's stronger than the
  word appearing once in the summary.
- **Prefix bonus** helps as-you-type — "reac" still matches "react".
- **No stemming**: "run" doesn't match "running". Add later with
  a stemmer if it matters; for a personal bookmark tool, it usually doesn't.
- **Stop-word filter**: common English words don't count on either side.
  Otherwise "the" would flood the top of the list.

## The tie-breaker

```js
.sort((left, right) =>
  right.score - left.score
  || new Date(right.save.createdAt).getTime() - new Date(left.save.createdAt).getTime()
)
```

Higher score first; among equal scores, newer wins. Chronology matters
because you're most often searching for something you saved recently and
half-remember.

## Why not lunr/fuse.js/meilisearch?

- Under ~10,000 saves per user, a linear scan is a few ms — imperceptible.
- Zero setup, zero index-maintenance code.
- When you outgrow it: rebuild an inverted index on save-write, look up on
  read. The `searchSaves` function signature (in, out) stays the same, so
  the callers don't change.

```
ponytail: linear scan. Rebuild an inverted index (per-user, per-word →
          save ids) once search feels slow. That's still ~50 lines.
```

## The self-check

Every module in `backend/src/lib/` ends with:

```js
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // run assertions on hand-built sample data
}
```

That block only fires when you run the file directly (`node src/lib/search.js`),
not when it's imported by the server. Ponytail's minimum: one runnable check
per non-trivial file. Trigger them all via `npm --prefix backend test`.

## Extending

- **Case-insensitive**: already yes — `tokens` lowercases.
- **Search inside notes**: add `const note = tokens(save.note);` and give
  it +2 or +3.
- **Boost recent saves**: multiply score by `1 + recencyBoost(createdAt)`
  where the boost decays over ~30 days.
- **Search across users** (admin dashboard): pass `database.saves` in
  unfiltered — the function doesn't care.
- **Highlight matches**: return match positions and let the UI wrap them
  in `<mark>`. See how modern search UIs do it (Algolia's
  `_highlightResult` is a good shape).

## Try it

```bash
node backend/src/lib/search.js
# → "search self-check ok"

# In the running app:
curl -s "http://localhost:4000/api/search?q=react%20hooks" \
  -H "Authorization: Bearer $TOKEN" | jq '.results[] | { title, _score }'
```
