// Team management API. All endpoints require an authenticated user.

import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

// Every route below is for signed-in users only.
router.use(requireAuth);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Shape a database row into the API response object.
function toTeam(row) {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    modifiedAt: row.modified_at,
  };
}

// GET /teams — list all teams (alphabetical, case-insensitive).
router.get("/", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT t.id, t.name, t.created_at, t.modified_at,
              (SELECT count(*) FROM tickets WHERE team_id = t.id) AS ticket_count,
              (SELECT count(*) FROM epics   WHERE team_id = t.id) AS epic_count
         FROM teams t
        ORDER BY lower(t.name)`
    );
    return res.json(
      rows.map((row) => ({
        ...toTeam(row),
        ticketCount: Number(row.ticket_count),
        epicCount: Number(row.epic_count),
      }))
    );
  } catch (err) {
    console.error("List teams error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// POST /teams — create a team.
router.post("/", async (req, res) => {
  const name =
    typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) {
    return res.status(400).json({ error: "Team name must not be empty." });
  }

  try {
    const { rows } = await pool.query(
      "INSERT INTO teams (name) VALUES ($1) RETURNING id, name, created_at, modified_at",
      [name]
    );
    return res.status(201).json(toTeam(rows[0]));
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ error: "A team with this name already exists." });
    }
    console.error("Create team error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// PATCH /teams/:id — rename a team.
router.patch("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Team not found." });
  }

  const name =
    typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name) {
    return res.status(400).json({ error: "Team name must not be empty." });
  }

  try {
    const { rows } = await pool.query(
      "UPDATE teams SET name = $1, modified_at = now() WHERE id = $2 RETURNING id, name, created_at, modified_at",
      [name, id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Team not found." });
    }
    return res.json(toTeam(rows[0]));
  } catch (err) {
    if (err.code === "23505") {
      return res
        .status(409)
        .json({ error: "A team with this name already exists." });
    }
    console.error("Rename team error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// DELETE /teams/:id — delete a team, but only if it has no epics or tickets.
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Team not found." });
  }

  const CONFLICT_MESSAGE =
    "This team cannot be deleted while it still contains epics or tickets.";

  try {
    const existing = await pool.query("SELECT id FROM teams WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Team not found." });
    }

    // Refuse deletion if anything still references this team.
    const refs = await pool.query(
      `SELECT
         (SELECT count(*) FROM epics   WHERE team_id = $1) AS epic_count,
         (SELECT count(*) FROM tickets WHERE team_id = $1) AS ticket_count`,
      [id]
    );
    const { epic_count, ticket_count } = refs.rows[0];
    if (Number(epic_count) > 0 || Number(ticket_count) > 0) {
      return res.status(409).json({ error: CONFLICT_MESSAGE });
    }

    await pool.query("DELETE FROM teams WHERE id = $1", [id]);
    return res.status(204).send();
  } catch (err) {
    // Safety net: the database RESTRICT rule also blocks the delete (race).
    if (err.code === "23503") {
      return res.status(409).json({ error: CONFLICT_MESSAGE });
    }
    console.error("Delete team error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

export default router;
