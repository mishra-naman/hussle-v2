# 07 — The Web App

The web app lives in `hussle/`. Vite + React 19, no router, no state
library, no CSS framework. Everything the client does routes through a
small handful of files:

```
hussle/src/
├── main.jsx            # bootstrap + service worker registration
├── App.jsx             # auth boundary + hash routing
├── AuthScreen.jsx      # login / register form
├── HussleApp.jsx       # the authenticated app (biggest file)
├── PublicCollection.jsx# unauthenticated shared-collection page
├── components.jsx      # <Modal>, <SaveCard>
├── api.js              # fetch client + download helpers
├── hooks.js            # useLocalStorage, useKeys, useToast, useDebounced
├── utils.js            # formatting + clipboard/download helpers
└── index.css           # design tokens + all UI styles
```

## Bootstrap

`main.jsx` does two things:

```js
createRoot(document.getElementById("root")).render(<StrictMode><App /></StrictMode>);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
```

- **Strict Mode** double-invokes effects in dev — catches state we forgot
  to make idempotent. React 19's stricter lint (`react-hooks/set-state-in-effect`)
  builds on this.
- **SW only in prod.** Vite dev needs a fresh page per HMR update; a SW
  cache would strand old bundles.

## `App.jsx` — auth boundary + tiny router

```js
export default function App() {
  const [token, setToken] = useLocalStorage("hussle.token", "");
  const [data, setData] = useState(null);
  …
  const route = useRoute();               // hash router
  const publicMatch = /^#?\/c\/([\w-]+)/.exec(route);
  if (publicMatch) return <PublicCollection slug={publicMatch[1]} />;
  if (booting)     return <div className="auth-screen">…</div>;
  if (!token)      return <AuthScreen busy={authBusy} error={authError} onSubmit={handleAuth} />;
  return <HussleApp token={token} data={data} refresh={refresh} onLogout={handleLogout} />;
}
```

- **`useLocalStorage("hussle.token", "")`** persists the session token
  across reloads. Every render pass reads it from state; the effect syncs
  writes to localStorage.
- **Hash routing** (`#/c/<slug>`) means no server rewrite rules — every
  static host serves `/index.html` correctly.
- **`refresh(nextToken)`** replays `/api/bootstrap`. `HussleApp` calls it
  after every mutation. Coarse but bulletproof: never any stale-state bug.

## `HussleApp.jsx` — the big one

One file, one big function component. It's ~500 lines and deliberately not
split further, because splitting it would only add ceremony — every piece
of state is tied together and lives in one place.

Structural map:

```
HussleApp
├── state
│   ├── UI: view, activeCollectionId, activeTag, activePlatform, search
│   ├── modals: composerOpen, newCollectionOpen, settingsOpen, helpOpen, readerOpen
│   ├── theme (persisted via useLocalStorage)
│   └── toast (via useToast)
│
├── derived
│   ├── filteredSaves = data.saves.filter(view / collection / platform / tag / search)
│   ├── activeCollection = data.collections.find(id)
│   └── selectedSave    = data.saves.find(id)
│
├── actions
│   ├── handleToggleSaved / handleArchive / handleMove / handleDelete
│   ├── handleOpenReader (fetches reader payload → sets readerData)
│   ├── handleShareCollection (toggles publicSlug, copies link)
│   ├── handleDeleteCollection
│   ├── onSaveDragStart / onCollectionDrop (drag-to-move)
│   └── openComposer / openNewCollection (bump keys → remount modals)
│
├── keyboard shortcuts
│   / focuses search
│   n opens composer
│   t toggles theme
│   ? opens help
│   esc closes modals / detail
│
├── render
│   ├── <header>  brand, theme toggle, ?, Settings, + Add
│   ├── <aside>   Views (All/Fav/Archive), Collections, Tags, Log out
│   ├── <main>    search + platform chips, active-context header, save grid
│   └── modals    Composer, NewCollection, Settings, Help, Reader, Detail
```

### Why so much local state?

Because every piece belongs to the same page. The moment you extract state
management, you buy indirection you have to jump through when reading. For
one screen, `useState` in the component that owns it is the fewest concepts.

### Why remount modals with `key`?

React 19's stricter lint flags "sync props into state via useEffect."
Cleanest workaround: bump a numeric `key` in the parent when opening.
The modal remounts with fresh `useState()` initializers computed from the
new props. Zero effect, zero cascading render.

```js
// parent
const [composerKey, setComposerKey] = useState(0);
function openComposer(seed) { setComposerSeed(seed); setComposerKey(k => k + 1); setComposerOpen(true); }

// jsx
<ComposerModal key={`composer-${composerKey}`} open={composerOpen} seed={composerSeed} … />
```

### The composer modal

Three things stacked in one component:

1. **URL input + Analyze button**: hits `/api/saves/analyze` and pre-fills
   title, summary, tags, suggested collection, platform, type.
2. **Manual fields**: title (required), summary, tags, collection picker.
3. **Save**: `POST /api/saves`, parent refreshes.

Local error state so validation messages appear inline.

### The reader modal

`handleOpenReader` sets `readerOpen: true` and `readerBusy: true`, then
`await api.reader(token, save.id)` — the endpoint from `06-backend-reader.md`.
When it resolves, `readerData` renders with paragraphs, byline, reading time.
If it fails, a toast fires and the modal closes.

### Drag-drop between collections

```js
function onSaveDragStart(event, save) {
  event.dataTransfer.setData("hussle/save", save.id);
  event.dataTransfer.effectAllowed = "move";
}
function onCollectionDrop(event, collection) {
  event.preventDefault();
  const id = event.dataTransfer.getData("hussle/save");
  const save = data.saves.find(s => s.id === id);
  if (save) handleMove(save, collection.id);
}
```

- Custom MIME type (`hussle/save`) is namespaced so we don't clash with
  images or files.
- The collection row does `onDragOver={e => e.preventDefault()}` — without
  that call, `drop` never fires.

## Extending

- **Multiple archives**: today `archived` is a boolean. If you want a
  "reading queue" separate from "done", add `status` (`inbox|reading|done|archived`).
  Update `filteredSaves` and the sidebar `VIEWS` array.
- **Notes/highlights**: `save.note` already exists on the DB shape. Add a
  textarea in the detail modal that calls `api.updateSave(id, { note })`.
- **Collections in a tree**: today `collections` is flat. Add
  `parentId` to the row and change `<aside>` to render nested `<details>`.
- **Search inside reader view**: cache the last N reader-view responses in
  a `useLocalStorage("hussle.readerCache")` map, search that alongside
  save.summary.
