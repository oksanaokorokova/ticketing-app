// Session helpers: create, look up, and delete login sessions, plus the
// cookie settings used to carry the session id to and from the browser.

import crypto from "node:crypto";
import { pool } from "./db.js";

// Cookie name that holds the session id.
export const SESSION_COOKIE = "sid";

// How long a session stays valid.
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// Cookie security settings (see explanation in chat):
// - httpOnly: not readable by page JavaScript
// - sameSite "lax": not sent to other sites
// - secure: HTTPS-only (enabled only in production; local dev uses http)
// - maxAge: lifetime in milliseconds
export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: SESSION_TTL_MS,
};

// Create a new session for a user and return its random id.
export async function createSession(userId) {
  const id = crypto.randomBytes(32).toString("hex"); // 256-bit random id
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await pool.query(
    "INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)",
    [id, userId, expiresAt]
  );
  return id;
}

// Return the user for a valid, unexpired session, or null.
export async function getSessionUser(sessionId) {
  if (!sessionId) return null;
  const { rows } = await pool.query(
    `SELECT u.id, u.email, u.email_verified
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > now()`,
    [sessionId]
  );
  return rows[0] || null;
}

// Remove a session (used on logout).
export async function deleteSession(sessionId) {
  if (!sessionId) return;
  await pool.query("DELETE FROM sessions WHERE id = $1", [sessionId]);
}
