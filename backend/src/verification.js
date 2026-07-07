// Email-verification logic: issue tokens and send the related emails.

import crypto from "node:crypto";
import { pool } from "./db.js";
import { sendMail } from "./mailer.js";

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Create a fresh verification token for a user. Issuing a new token
// invalidates earlier unused ones by removing them, so only the newest works.
export async function issueVerificationToken(userId) {
  await pool.query(
    "DELETE FROM email_verification_tokens WHERE user_id = $1 AND used_at IS NULL",
    [userId]
  );
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
  await pool.query(
    "INSERT INTO email_verification_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)",
    [userId, token, expiresAt]
  );
  return token;
}

function verificationLink(token) {
  // Points at the frontend verification screen, which then calls the backend.
  const base = process.env.PUBLIC_BASE_URL || "http://localhost:5173";
  return `${base}/verify?token=${token}`;
}

// New / unverified account: issue a token and email a verification link.
export async function sendVerificationEmail(userId, email) {
  const token = await issueVerificationToken(userId);
  const link = verificationLink(token);
  await sendMail({
    to: email,
    subject: "Verify your email address",
    text:
      `Welcome to the Ticketing System!\n\n` +
      `Please verify your email address by opening this link within 24 hours:\n${link}\n\n` +
      `If you did not create an account, you can safely ignore this message.`,
    html:
      `<p>Welcome to the Ticketing System!</p>` +
      `<p>Please verify your email address by opening this link within 24 hours:</p>` +
      `<p><a href="${link}">${link}</a></p>` +
      `<p>If you did not create an account, you can safely ignore this message.</p>`,
  });
}

// Existing, already-verified account: notify that someone tried to register.
export async function sendRegistrationAttemptEmail(email) {
  await sendMail({
    to: email,
    subject: "Registration attempt on your account",
    text:
      `Someone tried to register a new account using this email address, ` +
      `but an account already exists.\n\n` +
      `If this was you, please sign in instead, or reset your password if you have forgotten it.\n` +
      `If it wasn't you, no action is needed.`,
    html:
      `<p>Someone tried to register a new account using this email address, ` +
      `but an account already exists.</p>` +
      `<p>If this was you, please sign in instead, or reset your password if you have forgotten it.</p>` +
      `<p>If it wasn't you, no action is needed.</p>`,
  });
}
