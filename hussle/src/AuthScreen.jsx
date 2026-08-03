import { useState } from "react";

export function AuthScreen({ busy, error, onSubmit }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("demo@hussle.app");
  const [password, setPassword] = useState("Password123!");

  function submit(event) {
    event.preventDefault();
    onSubmit({ mode, name, email, password });
  }

  return (
    <div className="auth-screen">
      <div className="auth-card card">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div className="brand-dot" style={{ width: 12, height: 12, borderRadius: 3, background: "var(--accent)" }} />
          <h1 style={{ margin: 0, fontSize: 26, letterSpacing: "-0.02em" }}>hussle</h1>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          Save anything. Organize it your way.
        </p>
        <form onSubmit={submit} style={{ display: "grid", gap: 12, marginTop: 20 }}>
          {mode === "register" ? (
            <input
              className="input"
              placeholder="Your name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          ) : null}
          <input
            className="input"
            type="email"
            placeholder="you@example.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            className="input"
            type="password"
            placeholder="Password"
            autoComplete={mode === "register" ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error ? <div className="error-text">{error}</div> : null}
          <button className="btn btn-primary" disabled={busy} type="submit">
            {busy ? "…" : mode === "register" ? "Create account" : "Log in"}
          </button>
        </form>
        <div style={{ marginTop: 14, textAlign: "center" }}>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => setMode((m) => (m === "login" ? "register" : "login"))}
          >
            {mode === "login" ? "Need an account? Register" : "Have an account? Log in"}
          </button>
        </div>
        <div className="faint" style={{ marginTop: 20, fontSize: 12, textAlign: "center" }}>
          Demo: demo@hussle.app / Password123!
        </div>
      </div>
    </div>
  );
}
