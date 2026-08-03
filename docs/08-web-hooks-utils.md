# 08 — Hooks, utils, and reusable components

The building blocks in `hooks.js`, `utils.js`, and `components.jsx` are
small on purpose. Each one earns its keep — no "helper" gets added until it
has at least two callers.

## `hooks.js`

### `useLocalStorage(key, initial)`

State that persists across reloads. The initial value is read once (lazy
initializer), and every change writes back.

```js
const [value, setValue] = useState(() => {
  try {
    const stored = window.localStorage.getItem(key);
    return stored === null ? initial : JSON.parse(stored);
  } catch { return initial; }
});
useEffect(() => {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch {}
}, [key, value]);
```

- **Lazy init** means we don't hit `localStorage` on every re-render.
- **`try/catch`** covers Safari private mode, quota errors, and
  cross-origin iframe contexts.
- Used for `hussle.token` and `hussle.theme`. If you add "sidebar
  collapsed", use this.

### `useKeys(handlers)`

Global keyboard shortcuts, keyed by a compact combo string.

```js
useKeys({
  "/": () => searchInput.focus(),
  "n": () => openComposer(),
  "cmd+k": () => openPalette(),
  "escape": () => closeAllModals(),
  "!escape": () => forceCloseEven WhenInAField(),  // "!" prefix = fire even inside inputs
});
```

- Ignores keys pressed inside `<input>`, `<textarea>`, or `contentEditable`
  elements — otherwise typing "n" in the composer would open a new composer.
- **Force with `!` prefix** for shortcuts that should work everywhere
  (Escape typically).
- `useRef` for the handler map + one effect: the listener registers once,
  reads the latest handlers via the ref. Avoids re-attaching on every render.

### `useToast()`

Returns `{ toast, show }`. `show(message, tone)` sets a toast that clears
itself after 2.4 seconds. `tone = "error"` styles it red. Render `{toast}`
at the top of your component tree.

- One ref for the pending timeout so successive `show()` calls cancel the
  old timer. Otherwise a fast burst of toasts would jitter as they fought
  each other's clears.

### `useDebounced(value, delay)`

Standard debounce for search input. Instead of running the filter on every
keystroke:

```js
const [search, setSearch] = useState("");
const debouncedSearch = useDebounced(search, 250);
// use debouncedSearch inside useMemo(() => filter(...), [debouncedSearch])
```

## `utils.js`

Pure helpers, no React.

- **`formatRelative(iso)`** — "just now / 5m ago / 3h ago / 2d ago /
  4mo ago / 1y ago". No date-fns; a few branches on `Math.round(diff / 60_000)`.
- **`hostOf(url)`** — safe `URL` parse → hostname without `www.`.
- **`readFileAsText(file)`** — Promise wrapper around FileReader. Used
  by the import UI.
- **`downloadBlob(blob, filename)`** — creates an `<a href=blob:… download>`,
  clicks it, revokes the URL after a tick. The one-liner every SPA needs.
- **`copyToClipboard(text)`** — prefers `navigator.clipboard.writeText`;
  falls back to a hidden `<textarea> + execCommand("copy")` for insecure
  contexts (http://localhost is secure; other http:// isn't).

## `components.jsx`

### `<Modal open onClose size?>`

Backdrop + panel. Handles:
- **Escape closes it** (adds/removes a `keydown` listener while open).
- **Click on backdrop closes it** (but click on the panel doesn't — that
  distinction is via `onMouseDown` comparing `event.target` to the backdrop
  ref).
- **Body scroll lock** while open, restored on close (saved the previous
  `overflow` value so nested modals don't stomp it).
- **Size prop**: `"md"` default, `"lg"` for reader/settings.

No focus trap yet. If accessibility matters (it should for a shipping app),
add one — see WAI-ARIA authoring practices for dialog patterns.

### `<SaveCard item selected onOpen onToggleSaved onDragStart>`

Renders a single save. Three grid columns: platform avatar, body, actions.
Draggable via HTML5 drag-and-drop (`draggable + onDragStart`); the parent
handles the drop target.

The favorite button's `onClick={event.stopPropagation()}` prevents the row
click from also opening the detail modal.

## When to add another helper here

- If two callers need the same thing → move it in.
- If one caller needs it → keep it local.
- If it's five lines and clearly not reusable → don't extract.

Every helper adds one more file to grep through when you're chasing a bug.
Only pay that cost when you're saving more than one caller from copy-paste.
