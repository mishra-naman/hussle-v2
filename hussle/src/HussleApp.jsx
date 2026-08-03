import { useEffect, useMemo, useState } from "react";
import { api, fetchExport, publicCollectionUrl } from "./api.js";
import { useDebounced, useKeys, useLocalStorage, useToast } from "./hooks.js";
import { copyToClipboard, downloadBlob, hostOf, readFileAsText, formatRelative } from "./utils.js";
import { Modal, SaveCard } from "./components.jsx";

const VIEWS = [
  { id: "all", label: "All saves" },
  { id: "favorites", label: "Favorites" },
  { id: "archive", label: "Archive" },
];

// Parse PWA share-target params on first render; scrub the URL so refreshes
// don't reopen the composer.
function readShareIntent() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (!params.has("share")) return null;
  const seed = {
    url: params.get("url") || params.get("text") || "",
    title: params.get("title") || "",
  };
  window.history.replaceState({}, "", "/");
  return seed;
}

export function HussleApp({ token, data, refresh, onLogout }) {
  // ---- Global UI state ----
  const [theme, setTheme] = useLocalStorage("hussle.theme", "dark");
  const [view, setView] = useState("all");
  const [activeCollectionId, setActiveCollectionId] = useState("");
  const [activeTag, setActiveTag] = useState("");
  const [activePlatform, setActivePlatform] = useState("all");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounced(search, 250);

  const [selectedId, setSelectedId] = useState("");
  const [shareSeed] = useState(() => readShareIntent());
  const [composerOpen, setComposerOpen] = useState(Boolean(shareSeed));
  const [composerSeed, setComposerSeed] = useState(shareSeed);
  const [composerKey, setComposerKey] = useState(0);
  const [newCollectionOpen, setNewCollectionOpen] = useState(false);
  const [newCollectionKey, setNewCollectionKey] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [readerData, setReaderData] = useState(null);
  const [readerBusy, setReaderBusy] = useState(false);

  const { toast, show } = useToast();

  // Apply theme to root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);


  // ---- Derived data ----
  const selectedSave = data.saves.find((s) => s.id === selectedId) || null;

  const filteredSaves = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    return data.saves.filter((save) => {
      if (view === "archive" && !save.archived) return false;
      if (view !== "archive" && save.archived) return false;
      if (view === "favorites" && !save.saved) return false;
      if (activeCollectionId && save.collectionId !== activeCollectionId) return false;
      if (activePlatform !== "all" && save.platformId !== activePlatform) return false;
      if (activeTag && !save.tags.includes(activeTag)) return false;
      if (query) {
        const bag = `${save.title} ${save.summary} ${save.source} ${save.tags.join(" ")}`.toLowerCase();
        if (!bag.includes(query)) return false;
      }
      return true;
    });
  }, [data.saves, view, activeCollectionId, activePlatform, activeTag, debouncedSearch]);

  const activeCollection = data.collections.find((c) => c.id === activeCollectionId) || null;

  // ---- Actions ----
  async function performRefresh(message) {
    try {
      await refresh();
      if (message) show(message);
    } catch (error) {
      show(error.message || "Refresh failed.", "error");
    }
  }

  function openComposer(seed) {
    setComposerSeed(seed || null);
    setComposerKey((k) => k + 1);
    setComposerOpen(true);
  }
  function openNewCollection() {
    setNewCollectionKey((k) => k + 1);
    openNewCollection();
  }

  async function handleToggleSaved(save) {
    try {
      await api.updateSave(token, save.id, { saved: !save.saved });
      await performRefresh(save.saved ? "Removed from favorites." : "Favorited.");
    } catch (error) { show(error.message, "error"); }
  }

  async function handleArchive(save, archived) {
    try {
      await api.updateSave(token, save.id, { archived });
      setSelectedId("");
      await performRefresh(archived ? "Archived." : "Restored.");
    } catch (error) { show(error.message, "error"); }
  }

  async function handleMove(save, collectionId) {
    try {
      await api.updateSave(token, save.id, { collectionId });
      await performRefresh("Moved.");
    } catch (error) { show(error.message, "error"); }
  }

  async function handleDelete(save) {
    if (!confirm(`Delete "${save.title}"? This can't be undone.`)) return;
    try {
      await api.deleteSave(token, save.id);
      setSelectedId("");
      await performRefresh("Deleted.");
    } catch (error) { show(error.message, "error"); }
  }

  async function handleOpenReader(save) {
    if (!save.url) { show("No URL to read.", "error"); return; }
    setReaderOpen(true);
    setReaderData(null);
    setReaderBusy(true);
    try {
      const article = await api.reader(token, save.id);
      setReaderData(article);
    } catch (error) {
      show(error.message || "Could not fetch reader view.", "error");
      setReaderOpen(false);
    } finally { setReaderBusy(false); }
  }

  async function handleShareCollection(collection) {
    try {
      const updated = await api.shareCollection(token, collection.id, !collection.publicSlug);
      await performRefresh(updated.publicSlug ? "Public link created." : "Sharing disabled.");
      if (updated.publicSlug) {
        await copyToClipboard(publicCollectionUrl(updated.publicSlug));
        show("Public link copied to clipboard.");
      }
    } catch (error) { show(error.message, "error"); }
  }

  async function handleDeleteCollection(collection) {
    if (!confirm(`Delete "${collection.label}"? Saves will move to another collection.`)) return;
    try {
      await api.deleteCollection(token, collection.id);
      if (activeCollectionId === collection.id) setActiveCollectionId("");
      await performRefresh("Collection deleted.");
    } catch (error) { show(error.message, "error"); }
  }

  // Drag-drop: dropping a save onto a collection moves it.
  function onSaveDragStart(event, save) {
    event.dataTransfer.setData("hussle/save", save.id);
    event.dataTransfer.effectAllowed = "move";
  }
  function onCollectionDrop(event, collection) {
    event.preventDefault();
    const saveId = event.dataTransfer.getData("hussle/save");
    const save = data.saves.find((s) => s.id === saveId);
    if (!save) return;
    handleMove(save, collection.id);
  }

  // ---- Keyboard shortcuts ----
  useKeys({
    "/": () => document.getElementById("hussle-search")?.focus(),
    "n": () => openComposer(),
    "?": () => setHelpOpen((v) => !v),
    "t": () => setTheme((v) => (v === "dark" ? "light" : "dark")),
    "escape": () => { setSelectedId(""); setReaderOpen(false); },
    "!escape": () => { setSelectedId(""); setReaderOpen(false); setComposerOpen(false); setHelpOpen(false); setSettingsOpen(false); setNewCollectionOpen(false); },
  });

  return (
    <>
      {toast ? <div className={toast.tone === "error" ? "toast error" : "toast"}>{toast.message}</div> : null}

      <div className="app-shell">
        <header className="app-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button className="btn btn-ghost btn-sm" style={{ display: window.innerWidth <= 820 ? "inline-flex" : "none" }} onClick={() => setSidebarOpen((v) => !v)}>MENU</button>
            <div className="brand"><span className="brand-dot" /> hussle</div>
            <span className="faint" style={{ fontSize: 12 }}>
              {data.stats.saveCount} saves · {data.stats.collectionCount} collections
            </span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setTheme((v) => (v === "dark" ? "light" : "dark"))} title="Toggle theme (t)">{theme === "dark" ? "☀︎" : "☾"}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setHelpOpen(true)} title="Keyboard shortcuts (?)">?</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setSettingsOpen(true)}>Settings</button>
            <button className="btn btn-primary btn-sm" onClick={() => openComposer()}>+ Add save</button>
          </div>
        </header>

        <aside className={sidebarOpen ? "app-sidebar open" : "app-sidebar"}>
          <div>
            {VIEWS.map((v) => (
              <div
                key={v.id}
                className={view === v.id && !activeCollectionId && !activeTag ? "sidebar-row active" : "sidebar-row"}
                onClick={() => { setView(v.id); setActiveCollectionId(""); setActiveTag(""); setSidebarOpen(false); }}
              >
                <span>{v.label}</span>
                <span className="sidebar-count">
                  {v.id === "archive" ? data.stats.archivedCount : v.id === "favorites" ? data.stats.favoriteCount : data.stats.saveCount}
                </span>
              </div>
            ))}
          </div>

          <div className="sidebar-section-title" style={{ display: "flex", justifyContent: "space-between" }}>
            <span>Collections</span>
            <button className="btn btn-ghost btn-sm" style={{ padding: "2px 6px", fontSize: 10 }} onClick={() => openNewCollection()}>+</button>
          </div>
          {data.collections.map((collection) => (
            <div
              key={collection.id}
              className={activeCollectionId === collection.id ? "sidebar-row active" : "sidebar-row"}
              onClick={() => { setActiveCollectionId(collection.id); setActiveTag(""); setView("all"); setSidebarOpen(false); }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => onCollectionDrop(e, collection)}
              title="Drop a save here to move it"
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: collection.color }} />
                {collection.label}
                {collection.publicSlug ? <span title="Publicly shared" style={{ fontSize: 10, color: "var(--accent)" }}>●</span> : null}
              </span>
              <span className="sidebar-count">{collection.count}</span>
            </div>
          ))}

          {data.tags?.length ? (
            <>
              <div className="sidebar-section-title">Tags</div>
              <div className="tag-cloud" style={{ padding: "0 6px" }}>
                {data.tags.slice(0, 20).map((entry) => (
                  <span
                    key={entry.tag}
                    className={activeTag === entry.tag ? "chip active" : "chip"}
                    onClick={() => { setActiveTag(entry.tag === activeTag ? "" : entry.tag); setView("all"); }}
                    style={{ fontSize: 11, padding: "3px 9px" }}
                  >
                    #{entry.tag} <span className="faint" style={{ fontSize: 10 }}>{entry.count}</span>
                  </span>
                ))}
              </div>
            </>
          ) : null}

          <div style={{ marginTop: 24, padding: "0 6px" }}>
            <button className="btn btn-ghost btn-sm" onClick={onLogout}>Log out</button>
          </div>
        </aside>

        <main className="app-main">
          <div className="toolbar">
            <input
              id="hussle-search"
              className="input grow"
              placeholder="Search title, summary, tags, source…  (/)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span
                className={activePlatform === "all" ? "chip active" : "chip"}
                onClick={() => setActivePlatform("all")}
              >All</span>
              {data.platforms.map((platform) => (
                <span
                  key={platform.id}
                  className={activePlatform === platform.id ? "chip active" : "chip"}
                  onClick={() => setActivePlatform(platform.id === activePlatform ? "all" : platform.id)}
                  style={activePlatform === platform.id ? { borderColor: platform.color, color: platform.color, background: `${platform.color}22` } : {}}
                >
                  {platform.label}
                </span>
              ))}
            </div>
          </div>

          {(activeCollection || activeTag) ? (
            <div style={{ marginBottom: 14, display: "flex", alignItems: "center", gap: 10 }}>
              <span className="strong" style={{ fontSize: 20 }}>
                {activeCollection ? activeCollection.label : `#${activeTag}`}
              </span>
              <span className="faint" style={{ fontSize: 12 }}>{filteredSaves.length} saves</span>
              <button className="btn btn-ghost btn-sm" onClick={() => { setActiveCollectionId(""); setActiveTag(""); }}>Clear</button>
              {activeCollection ? (
                <>
                  <button className="btn btn-ghost btn-sm" onClick={() => handleShareCollection(activeCollection)}>
                    {activeCollection.publicSlug ? "Copy public link" : "Share publicly"}
                  </button>
                  {activeCollection.publicSlug ? (
                    <button className="btn btn-ghost btn-sm" onClick={() => handleShareCollection(activeCollection)}>Stop sharing</button>
                  ) : null}
                  <button className="btn btn-danger btn-sm" onClick={() => handleDeleteCollection(activeCollection)}>Delete</button>
                </>
              ) : null}
            </div>
          ) : null}

          {filteredSaves.length === 0 ? (
            <div className="empty">
              Nothing here yet. Press <kbd>N</kbd> to add a save, or import from your browser bookmarks in Settings.
            </div>
          ) : (
            <div className="save-grid">
              {filteredSaves.map((save) => (
                <SaveCard
                  key={save.id}
                  item={save}
                  selected={save.id === selectedId}
                  onOpen={(item) => setSelectedId(item.id)}
                  onToggleSaved={handleToggleSaved}
                  onDragStart={onSaveDragStart}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      <ComposerModal
        key={`composer-${composerKey}`}
        open={composerOpen}
        onClose={() => { setComposerOpen(false); setComposerSeed(null); }}
        seed={composerSeed}
        token={token}
        data={data}
        activeCollectionId={activeCollectionId}
        onSaved={() => { setComposerOpen(false); setComposerSeed(null); performRefresh("Saved."); }}
        onError={(msg) => show(msg, "error")}
      />

      <NewCollectionModal
        key={`newcol-${newCollectionKey}`}
        open={newCollectionOpen}
        onClose={() => setNewCollectionOpen(false)}
        token={token}
        onCreated={() => { setNewCollectionOpen(false); performRefresh("Collection created."); }}
        onError={(msg) => show(msg, "error")}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        token={token}
        data={data}
        onRefresh={performRefresh}
        onError={(msg) => show(msg, "error")}
        onLogout={onLogout}
      />

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />

      <ReaderModal
        open={readerOpen}
        onClose={() => setReaderOpen(false)}
        data={readerData}
        busy={readerBusy}
      />

      <Modal open={Boolean(selectedSave)} onClose={() => setSelectedId("")} size="lg">
        {selectedSave ? (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
              <span className="badge" style={{ background: `${selectedSave.platformColor}22`, color: selectedSave.platformColor }}>
                {selectedSave.platformShortLabel} · {selectedSave.type}
              </span>
              <span className="faint" style={{ fontSize: 12 }}>{formatRelative(selectedSave.createdAt)}</span>
            </div>
            <h2 style={{ margin: "0 0 8px" }}>{selectedSave.title}</h2>
            <p className="muted" style={{ marginTop: 0 }}>{selectedSave.source} · {hostOf(selectedSave.url)}</p>
            {selectedSave.summary ? <p style={{ marginTop: 12 }}>{selectedSave.summary}</p> : null}
            {selectedSave.tags?.length ? (
              <div className="save-tags" style={{ marginTop: 12 }}>
                {selectedSave.tags.map((tag) => <span className="save-tag" key={tag}>#{tag}</span>)}
              </div>
            ) : null}

            <div className="sidebar-section-title">Move to collection</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 16 }}>
              {data.collections.map((collection) => (
                <span
                  key={collection.id}
                  className={selectedSave.collectionId === collection.id ? "chip active" : "chip"}
                  onClick={() => handleMove(selectedSave, collection.id)}
                >
                  {collection.label}
                </span>
              ))}
            </div>

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {selectedSave.url ? <a className="btn btn-primary" href={selectedSave.url} target="_blank" rel="noreferrer noopener">Open original</a> : null}
              {selectedSave.url ? <button className="btn" onClick={() => handleOpenReader(selectedSave)}>Reader view</button> : null}
              <button className="btn" onClick={() => handleArchive(selectedSave, !selectedSave.archived)}>
                {selectedSave.archived ? "Restore" : "Archive"}
              </button>
              <button className="btn" onClick={() => handleToggleSaved(selectedSave)}>{selectedSave.saved ? "Unfavorite" : "Favorite"}</button>
              <button className="btn btn-danger" onClick={() => handleDelete(selectedSave)}>Delete</button>
            </div>
          </>
        ) : null}
      </Modal>
    </>
  );
}

function ComposerModal({ open, onClose, seed, token, data, activeCollectionId, onSaved, onError }) {
  // Parent bumps a key on open so this component remounts and useState
  // initializers rerun — cleaner than syncing props to state in an effect.
  const [url, setUrl] = useState(seed?.url || "");
  const [title, setTitle] = useState(seed?.title || "");
  const [summary, setSummary] = useState("");
  const [tags, setTags] = useState("");
  const [collectionId, setCollectionId] = useState(activeCollectionId || data.collections[0]?.id || "");
  const [platformId, setPlatformId] = useState(data.platforms[0]?.id || "");
  const [type, setType] = useState("article");
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    if (!url.trim()) { setError("Paste a URL first."); return; }
    setBusy(true); setError("");
    try {
      const result = await api.analyze(token, url.trim());
      setUrl(result.url);
      setTitle(result.title);
      setSummary(result.summary);
      setTags(result.suggestedTags.join(", "));
      if (result.suggestedCollectionId) setCollectionId(result.suggestedCollectionId);
      if (result.platformId) setPlatformId(result.platformId);
      setType(result.type || "article");
      setSource(result.source || "");
    } catch (err) { setError(err.message || "Analyze failed."); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!title.trim()) { setError("Title is required."); return; }
    setBusy(true); setError("");
    try {
      await api.createSave(token, { url, title, summary, tags, collectionId, platformId, type, source });
      onSaved();
    } catch (err) { setError(err.message || "Save failed."); onError?.(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Save anything</h2>
      <p className="muted" style={{ marginTop: 0 }}>Paste a URL to auto-detect, or fill in the fields manually.</p>
      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <input className="input" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn" onClick={analyze} disabled={busy}>Analyze</button>
        </div>
        <input className="input" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="input" placeholder="Summary" value={summary} onChange={(e) => setSummary(e.target.value)} />
        <input className="input" placeholder="Tags, comma-separated" value={tags} onChange={(e) => setTags(e.target.value)} />
        <div className="sidebar-section-title" style={{ margin: "6px 0 4px" }}>Collection</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {data.collections.map((c) => (
            <span key={c.id} className={collectionId === c.id ? "chip active" : "chip"} onClick={() => setCollectionId(c.id)}>{c.label}</span>
          ))}
        </div>
        {error ? <div className="error-text">{error}</div> : null}
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }}>Cancel</button>
          <button className="btn btn-primary" onClick={save} disabled={busy} style={{ flex: 1 }}>{busy ? "…" : "Save"}</button>
        </div>
      </div>
    </Modal>
  );
}

function NewCollectionModal({ open, onClose, token, onCreated, onError }) {
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    if (label.trim().length < 2) { onError?.("Name must be at least 2 characters."); return; }
    setBusy(true);
    try { await api.createCollection(token, { label, description }); onCreated(); }
    catch (err) { onError?.(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>New collection</h2>
      <div style={{ display: "grid", gap: 10 }}>
        <input className="input" placeholder="Name" value={label} onChange={(e) => setLabel(e.target.value)} />
        <textarea className="input" placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }}>Cancel</button>
          <button className="btn btn-primary" onClick={create} disabled={busy} style={{ flex: 1 }}>{busy ? "…" : "Create"}</button>
        </div>
      </div>
    </Modal>
  );
}

function SettingsModal({ open, onClose, token, data, onRefresh, onError, onLogout }) {
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);

  async function onImportFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const text = await readFileAsText(file);
      const source = file.name.endsWith(".json") ? "json" : "html";
      const result = await api.importContent(token, source, text);
      await onRefresh(`Imported ${result.importedCount} bookmarks.`);
    } catch (err) { onError?.(err.message); }
    finally { setImporting(false); event.target.value = ""; }
  }

  async function exportFormat(format) {
    setExporting(true);
    try {
      const { blob, filename } = await fetchExport(token, format);
      downloadBlob(blob, filename);
    } catch (err) { onError?.(err.message); }
    finally { setExporting(false); }
  }

  const bookmarklet = `javascript:(function(){var u=encodeURIComponent(location.href),t=encodeURIComponent(document.title);window.open(location.origin.replace(/:\\d+$/,'')+':5173/?share&url='+u+'&title='+t,'_blank');})();`;

  return (
    <Modal open={open} onClose={onClose} size="lg">
      <h2 style={{ marginTop: 0 }}>Settings</h2>

      <section style={{ marginTop: 16 }}>
        <div className="sidebar-section-title" style={{ margin: "0 0 8px" }}>Import</div>
        <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
          Import your browser bookmarks (Chrome/Firefox/Safari export as HTML) or a Hussle JSON export.
        </p>
        <label className="btn">
          {importing ? "Importing…" : "Choose file"}
          <input type="file" accept=".html,.json" onChange={onImportFile} disabled={importing} style={{ display: "none" }} />
        </label>
      </section>

      <section style={{ marginTop: 22 }}>
        <div className="sidebar-section-title" style={{ margin: "0 0 8px" }}>Export</div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => exportFormat("json")} disabled={exporting}>Download JSON</button>
          <button className="btn" onClick={() => exportFormat("html")} disabled={exporting}>Download bookmarks HTML</button>
        </div>
      </section>

      <section style={{ marginTop: 22 }}>
        <div className="sidebar-section-title" style={{ margin: "0 0 8px" }}>Bookmarklet</div>
        <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
          Drag this link to your browser's bookmark bar. Click it on any page to save it to Hussle.
        </p>
        <a className="btn btn-primary" href={bookmarklet} onClick={(e) => e.preventDefault()}>
          Save to Hussle
        </a>
      </section>

      <section style={{ marginTop: 22 }}>
        <div className="sidebar-section-title" style={{ margin: "0 0 8px" }}>Connected platforms</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {data.platforms.map((platform) => (
            <div key={platform.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: platform.color }} />
                <span className="strong">{platform.label}</span>
                <span className="faint" style={{ fontSize: 11 }}>{platform.description}</span>
              </span>
              <button
                className={platform.connected ? "btn btn-primary btn-sm" : "btn btn-sm"}
                onClick={async () => {
                  try { await api.updatePlatform(token, platform.id, { connected: !platform.connected }); await onRefresh(); }
                  catch (err) { onError?.(err.message); }
                }}
              >
                {platform.connected ? "Connected" : "Connect"}
              </button>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginTop: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
          <button className="btn btn-danger" onClick={onLogout}>Log out</button>
        </div>
      </section>
    </Modal>
  );
}

function HelpModal({ open, onClose }) {
  return (
    <Modal open={open} onClose={onClose}>
      <h2 style={{ marginTop: 0 }}>Keyboard shortcuts</h2>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <tbody>
          {[
            ["/", "Focus search"],
            ["N", "Add a new save"],
            ["T", "Toggle theme"],
            ["Esc", "Close panel or modal"],
            ["?", "Show/hide this help"],
          ].map(([key, description]) => (
            <tr key={key}>
              <td style={{ padding: "8px 0" }}><kbd>{key}</kbd></td>
              <td className="muted">{description}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="faint" style={{ fontSize: 12, marginTop: 16 }}>Tip: drag a save from the list onto a collection in the sidebar to move it.</p>
    </Modal>
  );
}

function ReaderModal({ open, onClose, data, busy }) {
  return (
    <Modal open={open} onClose={onClose} size="lg">
      {busy || !data ? (
        <p className="muted">Fetching reader view…</p>
      ) : (
        <div className="reader-body">
          <h1>{data.title}</h1>
          <div className="reader-meta">
            {data.host}
            {data.byline ? ` · by ${data.byline}` : ""}
            {" · "}{data.readingMinutes} min read · {data.wordCount.toLocaleString()} words
          </div>
          {data.description ? <p style={{ fontStyle: "italic", color: "var(--text-muted)" }}>{data.description}</p> : null}
          {data.paragraphs.length === 0 ? (
            <p className="muted">Couldn't extract paragraphs from this page — <a href={data.url} target="_blank" rel="noreferrer noopener">open the original</a>.</p>
          ) : (
            data.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)
          )}
          <div style={{ marginTop: 24, display: "flex", justifyContent: "space-between" }}>
            <a className="btn btn-primary" href={data.url} target="_blank" rel="noreferrer noopener">Open original</a>
            <button className="btn btn-ghost" onClick={onClose}>Close</button>
          </div>
        </div>
      )}
    </Modal>
  );
}
