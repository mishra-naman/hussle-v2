import { useEffect, useState, useTransition } from "react";
import { api } from "./api.js";
import { useLocalStorage } from "./hooks.js";
import { AuthScreen } from "./AuthScreen.jsx";
import { HussleApp } from "./HussleApp.jsx";
import { PublicCollection } from "./PublicCollection.jsx";

const STORAGE_TOKEN = "hussle.token";

// Very small hash router. #/c/<slug> renders the public view.
function useRoute() {
  const [route, setRoute] = useState(() => window.location.hash || window.location.pathname);
  useEffect(() => {
    function update() { setRoute(window.location.hash || window.location.pathname); }
    window.addEventListener("hashchange", update);
    window.addEventListener("popstate", update);
    return () => {
      window.removeEventListener("hashchange", update);
      window.removeEventListener("popstate", update);
    };
  }, []);
  return route;
}

export default function App() {
  const [token, setToken] = useLocalStorage(STORAGE_TOKEN, "");
  const [data, setData] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [, startTransition] = useTransition();
  const route = useRoute();

  useEffect(() => {
    let alive = true;
    async function boot() {
      if (!token) { setBooting(false); return; }
      try {
        const payload = await api.bootstrap(token);
        if (!alive) return;
        startTransition(() => setData(payload));
      } catch {
        if (alive) setToken("");
      } finally {
        if (alive) setBooting(false);
      }
    }
    boot();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh(nextToken = token) {
    const payload = await api.bootstrap(nextToken);
    startTransition(() => setData(payload));
    return payload;
  }

  async function handleAuth({ mode, name, email, password }) {
    setAuthBusy(true);
    setAuthError("");
    try {
      const result = mode === "register"
        ? await api.register({ name, email, password })
        : await api.login({ email, password });
      setToken(result.token);
      await refresh(result.token);
    } catch (error) {
      setAuthError(error.message || "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    const current = token;
    setToken("");
    setData(null);
    if (current) { try { await api.logout(current); } catch { /* ignore */ } }
  }

  // Public collection view (unauthenticated)
  const publicMatch = /^#?\/c\/([\w-]+)/.exec(route);
  if (publicMatch) {
    return <PublicCollection slug={publicMatch[1]} />;
  }

  if (booting) {
    return <div className="auth-screen"><div className="muted">Loading…</div></div>;
  }

  if (!token || !data) {
    return <AuthScreen busy={authBusy} error={authError} onSubmit={handleAuth} />;
  }

  return <HussleApp token={token} data={data} refresh={refresh} onLogout={handleLogout} />;
}
