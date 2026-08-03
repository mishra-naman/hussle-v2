import { useEffect, useRef } from "react";
import { formatRelative } from "./utils.js";

export function Modal({ open, onClose, children, size = "md" }) {
  const backdropRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" ref={backdropRef} onMouseDown={(e) => e.target === backdropRef.current && onClose()}>
      <div className={size === "lg" ? "modal modal-lg" : "modal"} role="dialog" aria-modal="true">
        {children}
      </div>
    </div>
  );
}

export function SaveCard({ item, selected, onOpen, onToggleSaved, onDragStart }) {
  return (
    <div
      className={selected ? "save-card selected" : "save-card"}
      onClick={() => onOpen(item)}
      draggable
      onDragStart={(event) => onDragStart?.(event, item)}
    >
      <div className="save-avatar" style={{ background: `${item.platformColor}22`, color: item.platformColor }}>
        {item.platformShortLabel}
      </div>
      <div className="save-body">
        <p className="save-title">{item.title}</p>
        <div className="save-meta">
          <span className="strong">{item.source}</span> · {formatRelative(item.createdAt)}
          {" · "}
          <span style={{ color: item.collectionColor }}>{item.collectionLabel}</span>
        </div>
        {item.summary ? <p className="save-summary">{item.summary}</p> : null}
        {item.tags?.length ? (
          <div className="save-tags">
            {item.tags.map((tag) => <span className="save-tag" key={tag}>#{tag}</span>)}
          </div>
        ) : null}
      </div>
      <div className="save-actions" onClick={(event) => event.stopPropagation()}>
        <button
          className={item.saved ? "icon-btn saved" : "icon-btn"}
          onClick={() => onToggleSaved(item)}
          title={item.saved ? "Unfavorite" : "Favorite"}
          aria-label={item.saved ? "Unfavorite" : "Favorite"}
        >
          {item.saved ? "★" : "☆"}
        </button>
      </div>
    </div>
  );
}
