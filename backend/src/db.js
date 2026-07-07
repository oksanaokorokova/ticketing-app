// Shared database connection pool.
// A "pool" keeps a few open connections ready and hands them out as needed,
// which is faster than opening a new connection for every query. The rest of
// the backend (and the migration runner) import `pool` from here.

import pg from "pg";

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});
