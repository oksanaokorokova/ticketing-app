// Authentication routes.
// Stage 2a: user registration. Email sending is added in stage 2c — the
// branches below already mark where each kind of message will be sent.

import { Router } from "express";
import { hash, verify } from "@node-rs/argon2";
import { pool } from "../db.js";
import {
  SESSION_COOKIE,
  cookieOptions,
  createSession,
  deleteSession,
} from "../sessions.js";
import { requireAuth } from "../middleware/requireAuth.js";
import {
  sendVerificationEmail,
  sendRegistrationAttemptEmail,
} from "../verification.js";

const router = Router();

// Basic email shape check: something@something.something, no spaces.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

// The single neutral answer returned whenever the request is well-formed,
// regardless of whether the email is new or already taken. This prevents
// leaking which addresses are registered.
const NEUTRAL_MESSAGE =
  "If the email address can be registered, a verification message has been sent. Please check your inbox.";

router.post("/register", async (req, res) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  // --- Direct validation errors: safe to report clearly. ---
  if (!EMAIL_RE.test(email)) {
    return res
      .status(400)
      .json({ error: "Please enter a valid email address." });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`,
    });
  }

  try {
    // Look up an existing account, comparing email case-insensitively.
    const existing = await pool.query(
      "SELECT id, email_verified FROM users WHERE lower(email) = lower($1)",
      [email]
    );

    if (existing.rows.length === 0) {
      // Case 1: brand-new email. Create an unverified user and email a link.
      // Never store the raw password — store an Argon2id hash of it.
      const passwordHash = await hash(password); // @node-rs/argon2 uses Argon2id by default
      const inserted = await pool.query(
        "INSERT INTO users (email, password_hash, email_verified) VALUES ($1, $2, false) RETURNING id",
        [email, passwordHash]
      );
      await sendVerificationEmail(inserted.rows[0].id, email);
    } else if (!existing.rows[0].email_verified) {
      // Case 2: email exists but is not verified. Resend a verification link.
      await sendVerificationEmail(existing.rows[0].id, email);
    } else {
      // Case 3: email exists and is already verified. Send a heads-up notice.
      await sendRegistrationAttemptEmail(email);
    }
  } catch (err) {
    // A unique-index violation (code 23505) can occur if two identical
    // signups race. Treat it like "email already exists": stay neutral.
    if (err.code !== "23505") {
      console.error("Registration error:", err);
      return res
        .status(500)
        .json({ error: "Something went wrong. Please try again later." });
    }
    // Duplicate email from a race: treated like an existing account —
    // fall through to the neutral response below.
  }

  // Same neutral response for all non-validation outcomes.
  return res.status(202).json({ message: NEUTRAL_MESSAGE });
});

// Same message for both "no such email" and "wrong password", so an attacker
// cannot tell which emails exist.
const INVALID_CREDENTIALS = "Invalid email or password.";

router.post("/login", async (req, res) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  try {
    const { rows } = await pool.query(
      "SELECT id, email, password_hash, email_verified FROM users WHERE lower(email) = lower($1)",
      [email]
    );
    const user = rows[0];

    // Unknown email: respond exactly like a wrong password.
    if (!user) {
      return res.status(401).json({ error: INVALID_CREDENTIALS });
    }

    const passwordOk = await verify(user.password_hash, password);
    if (!passwordOk) {
      return res.status(401).json({ error: INVALID_CREDENTIALS });
    }

    // Correct credentials but the email has not been verified yet.
    if (!user.email_verified) {
      return res.status(403).json({
        error:
          "Please verify your email address before signing in. You can request a new verification email.",
        code: "email_not_verified",
      });
    }

    // Success: start a session and hand the browser its cookie.
    const sessionId = await createSession(user.id);
    res.cookie(SESSION_COOKIE, sessionId, cookieOptions);
    return res.status(200).json({ id: user.id, email: user.email });
  } catch (err) {
    console.error("Login error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

router.post("/logout", async (req, res) => {
  try {
    await deleteSession(req.cookies?.[SESSION_COOKIE]);
  } catch (err) {
    console.error("Logout error:", err);
  }
  // Clear the cookie regardless, so the browser stops sending it.
  res.clearCookie(SESSION_COOKIE, { path: "/" });
  return res.status(200).json({ message: "Signed out." });
});

router.get("/me", requireAuth, (req, res) => {
  return res.json({
    id: req.user.id,
    email: req.user.email,
    emailVerified: req.user.email_verified,
  });
});

// Verify an email address via the single-use token from the email link.
// The token is allowed in the URL here — this is the one documented exception.
router.get("/verify", async (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  const INVALID_TOKEN =
    "This verification link is invalid or has expired. Please request a new verification email.";
  const SUCCESS_MESSAGE = "Your email has been verified. You can now sign in.";

  if (!token) {
    return res.status(400).json({ error: INVALID_TOKEN });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Lock the token row so concurrent requests can't verify twice.
    const { rows } = await client.query(
      "SELECT id, user_id, expires_at, used_at FROM email_verification_tokens WHERE token = $1 FOR UPDATE",
      [token]
    );
    const record = rows[0];

    // Unknown token (garbage / forged): genuine error.
    if (!record) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: INVALID_TOKEN });
    }

    // Already used: this token already verified the account. Report success
    // idempotently instead of a false error. This covers duplicate hits from
    // React StrictMode (dev), email security scanners, browser prefetch, page
    // refresh and double-clicks. The verification mutation still ran only once
    // (when the token was first used), so single-use behavior is preserved.
    if (record.used_at !== null) {
      await client.query("ROLLBACK");
      return res.status(200).json({ message: SUCCESS_MESSAGE });
    }

    // Unused but expired: genuine error.
    if (new Date(record.expires_at) <= new Date()) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: INVALID_TOKEN });
    }

    // Valid and unused: verify the account and consume the token, once.
    await client.query(
      "UPDATE users SET email_verified = true, modified_at = now() WHERE id = $1",
      [record.user_id]
    );
    await client.query(
      "UPDATE email_verification_tokens SET used_at = now() WHERE id = $1",
      [record.id]
    );
    await client.query("COMMIT");

    return res.status(200).json({ message: SUCCESS_MESSAGE });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Verification error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  } finally {
    client.release();
  }
});

// Resend a verification email for an unverified account. Neutral response.
router.post("/resend-verification", async (req, res) => {
  const email =
    typeof req.body?.email === "string" ? req.body.email.trim() : "";

  try {
    if (EMAIL_RE.test(email)) {
      const { rows } = await pool.query(
        "SELECT id, email_verified FROM users WHERE lower(email) = lower($1)",
        [email]
      );
      const user = rows[0];
      // Only send when the account exists and is still unverified.
      if (user && !user.email_verified) {
        await sendVerificationEmail(user.id, email);
      }
    }
  } catch (err) {
    // Log but stay neutral, so nothing about the address is revealed.
    console.error("Resend verification error:", err);
  }

  return res.status(202).json({ message: NEUTRAL_MESSAGE });
});

export default router;
