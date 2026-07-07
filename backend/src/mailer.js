// Low-level email sending.
// Builds a nodemailer transport from environment variables so the SMTP
// target can be switched (Mailpit in dev, relay1.dataart.com in prod)
// without any code change.

import nodemailer from "nodemailer";

const smtpUser = process.env.SMTP_USER || "";
const smtpPass = process.env.SMTP_PASS || "";

const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "mailpit",
  port: Number(process.env.SMTP_PORT || 1025),
  secure: process.env.SMTP_SECURE === "true", // true only for implicit-TLS ports (e.g. 465)
  // Only send credentials if they are configured (Mailpit needs none).
  auth: smtpUser || smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
});

const MAIL_FROM =
  process.env.MAIL_FROM || "Ticketing System <no-reply@ticketing.local>";

export async function sendMail({ to, subject, text, html }) {
  await transport.sendMail({ from: MAIL_FROM, to, subject, text, html });
}
