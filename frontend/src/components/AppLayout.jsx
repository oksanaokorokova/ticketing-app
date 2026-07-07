import { useEffect, useState } from "react";
import { Navigate, Outlet, Link, useNavigate } from "react-router-dom";
import { apiFetch } from "../api.js";

// Layout for signed-in pages. It checks the session (via /auth/me), then
// renders a header with navigation and a Log out button, and the page below.
// Not signed in -> redirect to the login screen.
export default function AppLayout() {
  const navigate = useNavigate();
  const [state, setState] = useState({ status: "loading", user: null });

  useEffect(() => {
    apiFetch("/auth/me")
      .then((res) => {
        if (res.ok) setState({ status: "authed", user: res.data });
        else setState({ status: "unauthed", user: null });
      })
      .catch(() => setState({ status: "unauthed", user: null }));
  }, []);

  async function handleLogout() {
    await apiFetch("/auth/logout", { method: "POST" });
    navigate("/login");
  }

  if (state.status === "loading") {
    return <p className="muted" style={{ padding: 20 }}>Loading…</p>;
  }
  if (state.status === "unauthed") {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <header className="app-header">
        <div className="header-left">
          <strong>Ticketing System</strong>
          <nav className="header-nav">
            <Link to="/board">Board</Link>
            <Link to="/teams">Teams</Link>
            <Link to="/epics">Epics</Link>
          </nav>
        </div>
        <div className="header-right">
          <span className="muted">{state.user?.email}</span>
          <button type="button" className="secondary" onClick={handleLogout}>
            Log out
          </button>
        </div>
      </header>
      <main className="app-main">
        <Outlet context={{ user: state.user }} />
      </main>
    </>
  );
}
