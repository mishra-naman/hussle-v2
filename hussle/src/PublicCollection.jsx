import { useEffect, useState } from "react";
import { fetchPublicCollection } from "./api.js";
import { formatRelative, hostOf } from "./utils.js";

export function PublicCollection({ slug }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    fetchPublicCollection(slug)
      .then((payload) => { if (alive) setData(payload); })
      .catch((err) => { if (alive) setError(err.message || "Could not load."); });
    return () => { alive = false; };
  }, [slug]);

  if (error) {
    return (
      <div className="public-shell">
        <h1>Not found</h1>
        <p className="muted">{error}</p>
        <a className="link" href="/">Back to Hussle</a>
      </div>
    );
  }
  if (!data) return <div className="public-shell muted">Loading…</div>;

  return (
    <div className="public-shell">
      <div className="public-header">
        <div className="badge" style={{ background: `${data.collection.color}22`, color: data.collection.color }}>
          {data.collection.badge}
        </div>
        <h1>{data.collection.label}</h1>
        <p className="muted">{data.collection.description}</p>
        <p className="faint" style={{ fontSize: 12 }}>{data.collection.count} saves · shared via Hussle</p>
      </div>
      <div className="save-grid">
        {data.saves.map((save) => (
          <a
            key={save.id}
            className="save-card"
            href={save.url}
            target="_blank"
            rel="noreferrer noopener"
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <div className="save-avatar" style={{ background: `${save.platformColor}22`, color: save.platformColor }}>
              {save.type.slice(0, 2).toUpperCase()}
            </div>
            <div className="save-body">
              <p className="save-title">{save.title}</p>
              <div className="save-meta">
                {hostOf(save.url)} · {formatRelative(save.createdAt)}
              </div>
              {save.summary ? <p className="save-summary">{save.summary}</p> : null}
              {save.tags?.length ? (
                <div className="save-tags">
                  {save.tags.map((tag) => <span className="save-tag" key={tag}>#{tag}</span>)}
                </div>
              ) : null}
            </div>
          </a>
        ))}
      </div>
      <div style={{ textAlign: "center", marginTop: 40 }}>
        <a className="link" href="/">Build your own collection with Hussle →</a>
      </div>
    </div>
  );
}
