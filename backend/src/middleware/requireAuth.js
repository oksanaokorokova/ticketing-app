// Middleware that allows only authenticated users through.
// It reads the session cookie, loads the matching user, and attaches it to
// req.user. If there is no valid session it responds with 401.
// Reused by /auth/me now and by all business endpoints in later stages.

import { SESSION_COOKIE, getSessionUser } from "../sessions.js";

export async function requireAuth(req, res, next) {
  try {
    const user = await getSessionUser(req.cookies?.[SESSION_COOKIE]);
    if (!user) {
      return res.status(401).json({ error: "Authentication required." });
    }
    req.user = user;
    next();
  } catch (err) {
    console.error("Auth check failed:", err);
    res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
}
