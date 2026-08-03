import { useEffect, useState, useCallback, useRef } from "react";

// Sync a piece of state with localStorage. Reads once on mount; writes on change.
export function useLocalStorage(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? initial : JSON.parse(stored);
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(value)); }
    catch { /* quota, private mode — ignore */ }
  }, [key, value]);
  return [value, setValue];
}

// Global keyboard shortcuts. handlers = { "cmd+k": fn, "n": fn, "/": fn }.
// Ignores keypresses while an input/textarea is focused unless the binding
// starts with "!" (force).
export function useKeys(handlers) {
  const ref = useRef(handlers);
  useEffect(() => { ref.current = handlers; });
  useEffect(() => {
    function onKeyDown(event) {
      const target = event.target;
      const inField = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      const parts = [];
      if (event.metaKey || event.ctrlKey) parts.push("cmd");
      if (event.shiftKey && event.key.length > 1) parts.push("shift");
      parts.push(event.key.toLowerCase());
      const combo = parts.join("+");
      const map = ref.current;
      for (const [binding, handler] of Object.entries(map)) {
        const forced = binding.startsWith("!");
        const key = forced ? binding.slice(1) : binding;
        if (key === combo) {
          if (inField && !forced) return;
          event.preventDefault();
          handler(event);
          return;
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

// Toast helper. Returns { show(msg, tone), toast } — render {toast}.
export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((message, tone = "info") => {
    setToast({ message, tone });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2400);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  return { toast, show };
}

// Debounced value — updates only after `delay` ms of stability.
export function useDebounced(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}
