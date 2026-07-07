// Small helper around fetch for talking to the backend.
// - Requests go through the Vite proxy at /api (see vite.config.js).
// - credentials: "include" makes the browser send and store the session
//   cookie, so login sessions work across requests.
// Returns a uniform { ok, status, data } shape.

const API_BASE = "/api";

export async function apiFetch(path, { method = "GET", body } = {}) {
  const options = {
    method,
    credentials: "include",
    headers: {},
  };

  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${path}`, options);

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Some responses may have no JSON body; that's fine.
  }

  return { ok: response.ok, status: response.status, data };
}
