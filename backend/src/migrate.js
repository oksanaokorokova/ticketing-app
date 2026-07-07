// Migration runner.
// Applies every .sql file in ../migrations that hasn't been applied yet,
// tracking applied files in a schema_migrations table so it is safe to run
// repeatedly (already-applied files are skipped).

import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { pool } from "./db.js";

const migrationsDir = fileURLToPath(new URL("../migrations", import.meta.url));

// Wait for the database to accept connections. Compose starts the backend only
// after the DB reports healthy, but a few retries make startup more robust.
async function waitForDatabase(retries = 10, delayMs = 1000) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query("SELECT 1");
      return;
    } catch (err) {
      if (attempt === retries) throw err;
      console.log(`Database not ready yet (attempt ${attempt}/${retries})…`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

export async function runMigrations() {
  await waitForDatabase();

  // Ledger of applied migrations. This is the only metadata a fresh DB holds.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename   TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const files = (await readdir(migrationsDir))
    .filter((name) => name.endsWith(".sql"))
    .sort(); // run in filename order: 001_, 002_, …

  const { rows } = await pool.query("SELECT filename FROM schema_migrations");
  const applied = new Set(rows.map((row) => row.filename));

  for (const file of files) {
    if (applied.has(file)) continue;

    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    const client = await pool.connect();
    try {
      // Run each migration inside a transaction: if any statement fails,
      // the whole file is rolled back and nothing is half-applied.
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log(`Applied migration: ${file}`);
    } catch (err) {
      await client.query("ROLLBACK");
      console.error(`Migration failed: ${file}`);
      throw err;
    } finally {
      client.release();
    }
  }

  console.log("Migrations up to date.");
}

// Allow running this file on its own: `node src/migrate.js`
if (process.argv[1] && process.argv[1].endsWith("migrate.js")) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
