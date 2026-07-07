// Integration tests for the key business rules.
// They run the real Express app against a dedicated test database
// (see README: "Running tests"). The database is created, migrated, and
// truncated between tests automatically.

import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";

import { app } from "../src/server.js";
import { pool } from "../src/db.js";
import { runMigrations } from "../src/migrate.js";

let server;
let baseUrl;

// Create the *_test database if it does not exist yet. Guard against pointing
// at anything but a test database, so we never wipe development data.
async function ensureTestDatabase() {
  const dbUrl = process.env.DATABASE_URL;
  const target = decodeURIComponent(new URL(dbUrl).pathname.replace(/^\//, ""));
  if (!target.endsWith("_test")) {
    throw new Error(
      "Refusing to run tests: DATABASE_URL must point to a *_test database."
    );
  }
  const adminUrl = new URL(dbUrl);
  adminUrl.pathname = "/postgres";
  const client = new pg.Client({ connectionString: adminUrl.toString() });
  await client.connect();
  const exists = await client.query(
    "SELECT 1 FROM pg_database WHERE datname = $1",
    [target]
  );
  if (exists.rowCount === 0) {
    await client.query(`CREATE DATABASE "${target}"`);
  }
  await client.end();
}

async function resetData() {
  await pool.query(
    "TRUNCATE tickets, epics, teams, comments, email_verification_tokens, sessions, users RESTART IDENTITY CASCADE"
  );
}

// Minimal HTTP helper: returns { status, data, setCookie }.
async function req(method, path, { body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (cookie) headers["Cookie"] = cookie;
  const res = await fetch(baseUrl + path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    // no JSON body (e.g. 204)
  }
  return { status: res.status, data, setCookie: res.headers.get("set-cookie") };
}

// Register a user and mark it verified, then return a login cookie.
async function signedInUser(email, password = "password123") {
  await req("POST", "/auth/register", { body: { email, password } });
  await pool.query(
    "UPDATE users SET email_verified = true WHERE lower(email) = lower($1)",
    [email]
  );
  const res = await req("POST", "/auth/login", { body: { email, password } });
  return res.setCookie.split(";")[0]; // "sid=..."
}

async function createTeam(cookie, name) {
  return (await req("POST", "/teams", { body: { name }, cookie })).data;
}
async function createEpic(cookie, teamId, title) {
  return (await req("POST", "/epics", { body: { teamId, title }, cookie })).data;
}
async function createTicket(cookie, fields) {
  return (await req("POST", "/tickets", { body: fields, cookie })).data;
}

before(async () => {
  await ensureTestDatabase();
  await runMigrations();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

beforeEach(async () => {
  await resetData();
});

test("password is stored hashed, not as plain text", async () => {
  await req("POST", "/auth/register", {
    body: { email: "hash@example.com", password: "password123" },
  });
  const { rows } = await pool.query(
    "SELECT password_hash FROM users WHERE lower(email) = lower($1)",
    ["hash@example.com"]
  );
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].password_hash, "password123");
  assert.match(rows[0].password_hash, /^\$argon2/);
});

test("email is unique case-insensitively", async () => {
  await req("POST", "/auth/register", {
    body: { email: "User@example.com", password: "password123" },
  });
  await req("POST", "/auth/register", {
    body: { email: "user@example.com", password: "password123" },
  });
  const { rows } = await pool.query("SELECT count(*)::int AS count FROM users");
  assert.equal(rows[0].count, 1);
});

test("a team with an epic cannot be deleted (409)", async () => {
  const cookie = await signedInUser("teams@example.com");
  const team = await createTeam(cookie, "Team A");
  await createEpic(cookie, team.id, "Epic A");

  const res = await req("DELETE", `/teams/${team.id}`, { cookie });
  assert.equal(res.status, 409);
});

test("an epic referenced by a ticket cannot be deleted (409)", async () => {
  const cookie = await signedInUser("epics@example.com");
  const team = await createTeam(cookie, "Team A");
  const epic = await createEpic(cookie, team.id, "Epic A");
  await createTicket(cookie, {
    teamId: team.id,
    type: "bug",
    title: "T1",
    body: "Body",
    epicId: epic.id,
  });

  const res = await req("DELETE", `/epics/${epic.id}`, { cookie });
  assert.equal(res.status, 409);
});

test("a ticket's epic must belong to the ticket's team (400)", async () => {
  const cookie = await signedInUser("epicteam@example.com");
  const teamA = await createTeam(cookie, "Team A");
  const teamB = await createTeam(cookie, "Team B");
  const epicA = await createEpic(cookie, teamA.id, "Epic A");

  const res = await req("POST", "/tickets", {
    cookie,
    body: {
      teamId: teamB.id,
      type: "bug",
      title: "Cross-team",
      body: "Body",
      epicId: epicA.id,
    },
  });
  assert.equal(res.status, 400);
});

test("modifiedAt changes on a real edit but not when a comment is added", async () => {
  const cookie = await signedInUser("modified@example.com");
  const team = await createTeam(cookie, "Team A");
  const ticket = await createTicket(cookie, {
    teamId: team.id,
    type: "bug",
    title: "Original",
    body: "Body",
  });

  // Real change: modifiedAt should advance.
  const edited = await req("PATCH", `/tickets/${ticket.id}`, {
    cookie,
    body: { state: "in_progress" },
  });
  assert.equal(edited.status, 200);
  assert.notEqual(edited.data.modifiedAt, ticket.modifiedAt);
  const afterEdit = edited.data.modifiedAt;

  // Adding a comment must NOT change the ticket's modifiedAt.
  const comment = await req("POST", `/tickets/${ticket.id}/comments`, {
    cookie,
    body: { body: "A comment" },
  });
  assert.equal(comment.status, 201);

  const reloaded = await req("GET", `/tickets/${ticket.id}`, { cookie });
  assert.equal(reloaded.data.modifiedAt, afterEdit);
});

test("protected endpoints require authentication (401)", async () => {
  assert.equal((await req("GET", "/teams")).status, 401);
  assert.equal((await req("GET", "/epics")).status, 401);
  assert.equal((await req("GET", "/tickets")).status, 401);
});
