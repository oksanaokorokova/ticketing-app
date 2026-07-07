// Epic management API. All endpoints require an authenticated user.

import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

// Every route below is for signed-in users only.
router.use(requireAuth);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Shape a database row into the API response object.
function toEpic(row) {
  return {
    id: row.id,
    teamId: row.team_id,
    title: row.title,
    description: row.description,
    createdAt: row.created_at,
    modifiedAt: row.modified_at,
  };
}

// Normalize an optional description: blank or missing becomes null.
function normalizeDescription(value) {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

// GET /epics  (optionally /epics?teamId=<uuid>) — list epics.
router.get("/", async (req, res) => {
  const { teamId } = req.query;

  try {
    let result;
    if (teamId !== undefined) {
      if (!UUID_RE.test(teamId)) {
        return res.status(400).json({ error: "Invalid team id." });
      }
      result = await pool.query(
        `SELECT e.id, e.team_id, e.title, e.description, e.created_at, e.modified_at,
                (SELECT count(*) FROM tickets WHERE epic_id = e.id) AS ticket_count
           FROM epics e
          WHERE e.team_id = $1
          ORDER BY lower(e.title)`,
        [teamId]
      );
    } else {
      result = await pool.query(
        `SELECT e.id, e.team_id, e.title, e.description, e.created_at, e.modified_at,
                (SELECT count(*) FROM tickets WHERE epic_id = e.id) AS ticket_count
           FROM epics e
          ORDER BY lower(e.title)`
      );
    }
    return res.json(
      result.rows.map((row) => ({
        ...toEpic(row),
        ticketCount: Number(row.ticket_count),
      }))
    );
  } catch (err) {
    console.error("List epics error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// POST /epics — create an epic in an existing team.
router.post("/", async (req, res) => {
  const teamId = typeof req.body?.teamId === "string" ? req.body.teamId : "";
  const title =
    typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = normalizeDescription(req.body?.description);

  if (!UUID_RE.test(teamId)) {
    return res.status(400).json({ error: "A valid team is required." });
  }
  if (!title) {
    return res.status(400).json({ error: "Epic title must not be empty." });
  }

  try {
    // The team must exist before we create an epic in it.
    const team = await pool.query("SELECT id FROM teams WHERE id = $1", [teamId]);
    if (team.rows.length === 0) {
      return res.status(400).json({ error: "The selected team does not exist." });
    }

    const { rows } = await pool.query(
      "INSERT INTO epics (team_id, title, description) VALUES ($1, $2, $3) RETURNING id, team_id, title, description, created_at, modified_at",
      [teamId, title, description]
    );
    return res.status(201).json(toEpic(rows[0]));
  } catch (err) {
    // Safety net: foreign-key violation means the team disappeared meanwhile.
    if (err.code === "23503") {
      return res.status(400).json({ error: "The selected team does not exist." });
    }
    console.error("Create epic error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// PATCH /epics/:id — edit title and description. The team cannot change.
router.patch("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Epic not found." });
  }

  const title =
    typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const description = normalizeDescription(req.body?.description);
  if (!title) {
    return res.status(400).json({ error: "Epic title must not be empty." });
  }

  try {
    const existing = await pool.query(
      "SELECT team_id FROM epics WHERE id = $1",
      [id]
    );
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Epic not found." });
    }

    // Moving an epic between teams is out of scope: reject a different team.
    if (
      typeof req.body?.teamId === "string" &&
      req.body.teamId !== existing.rows[0].team_id
    ) {
      return res
        .status(400)
        .json({ error: "An epic's team cannot be changed." });
    }

    const { rows } = await pool.query(
      "UPDATE epics SET title = $1, description = $2, modified_at = now() WHERE id = $3 RETURNING id, team_id, title, description, created_at, modified_at",
      [title, description, id]
    );
    return res.json(toEpic(rows[0]));
  } catch (err) {
    console.error("Update epic error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// DELETE /epics/:id — delete, but only if no tickets reference it.
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Epic not found." });
  }

  const CONFLICT_MESSAGE =
    "This epic cannot be deleted while tickets still reference it.";

  try {
    const existing = await pool.query("SELECT id FROM epics WHERE id = $1", [id]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: "Epic not found." });
    }

    const refs = await pool.query(
      "SELECT count(*) AS ticket_count FROM tickets WHERE epic_id = $1",
      [id]
    );
    if (Number(refs.rows[0].ticket_count) > 0) {
      return res.status(409).json({ error: CONFLICT_MESSAGE });
    }

    await pool.query("DELETE FROM epics WHERE id = $1", [id]);
    return res.status(204).send();
  } catch (err) {
    if (err.code === "23503") {
      return res.status(409).json({ error: CONFLICT_MESSAGE });
    }
    console.error("Delete epic error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

export default router;
