import { Outlet } from "react-router-dom";

// Shared shell: a header (where the Log out menu will live later) and the
// content area where each page renders via <Outlet />.
export default function Layout() {
  return (
    <>
      <header className="app-header">
        <h1>Ticketing System</h1>
        {/* User menu with Log out will go here in a later stage. */}
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
