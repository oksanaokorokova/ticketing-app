// Ticket management API. All endpoints require an authenticated user.

import { Router } from "express";
import { pool } from "../db.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

// Every route below is for signed-in users only.
router.use(requireAuth);

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TYPES = ["bug", "feature", "fix"];
const STATES = [
  "new",
  "ready_for_implementation",
  "in_progress",
  "ready_for_acceptance",
  "done",
];

const TYPE_ERROR = "Type must be one of: bug, feature, fix.";
const STATE_ERROR =
  "State must be one of: new, ready_for_implementation, in_progress, ready_for_acceptance, done.";

// Shape a database row into the API response object.
function toTicket(row) {
  return {
    id: row.id,
    teamId: row.team_id,
    type: row.type,
    state: row.state,
    epicId: row.epic_id,
    title: row.title,
    body: row.body,
    createdBy: row.created_by,
    createdAt: row.created_at,
    modifiedAt: row.modified_at,
  };
}

// Check that a team exists.
async function teamExists(teamId) {
  const { rows } = await pool.query("SELECT id FROM teams WHERE id = $1", [teamId]);
  return rows.length > 0;
}

// Check that an epic exists AND belongs to the given team.
async function epicBelongsToTeam(epicId, teamId) {
  const { rows } = await pool.query(
    "SELECT id FROM epics WHERE id = $1 AND team_id = $2",
    [epicId, teamId]
  );
  return rows.length > 0;
}

// GET /tickets  (optionally /tickets?teamId=<uuid>) — list tickets.
router.get("/", async (req, res) => {
  const { teamId } = req.query;
  try {
    let result;
    if (teamId !== undefined) {
      if (!UUID_RE.test(teamId)) {
        return res.status(400).json({ error: "Invalid team id." });
      }
      result = await pool.query(
        "SELECT * FROM tickets WHERE team_id = $1 ORDER BY modified_at DESC",
        [teamId]
      );
    } else {
      result = await pool.query("SELECT * FROM tickets ORDER BY modified_at DESC");
    }
    return res.json(result.rows.map(toTicket));
  } catch (err) {
    console.error("List tickets error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// GET /tickets/:id — a single ticket with all fields.
router.get("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Ticket not found." });
  }
  try {
    const { rows } = await pool.query(
      `SELECT t.*, u.email AS created_by_email
         FROM tickets t
         JOIN users u ON u.id = t.created_by
        WHERE t.id = $1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Ticket not found." });
    }
    return res.json({ ...toTicket(rows[0]), createdByEmail: rows[0].created_by_email });
  } catch (err) {
    console.error("Get ticket error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// POST /tickets — create a ticket.
router.post("/", async (req, res) => {
  const teamId = typeof req.body?.teamId === "string" ? req.body.teamId : "";
  const type = req.body?.type;
  const state = req.body?.state === undefined ? "new" : req.body.state;
  const title =
    typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const body = typeof req.body?.body === "string" ? req.body.body : "";
  const epicId =
    req.body?.epicId === undefined || req.body?.epicId === null
      ? null
      : req.body.epicId;

  // --- Field validation ---
  if (!UUID_RE.test(teamId)) {
    return res.status(400).json({ error: "A valid team is required." });
  }
  if (!TYPES.includes(type)) {
    return res.status(400).json({ error: TYPE_ERROR });
  }
  if (!STATES.includes(state)) {
    return res.status(400).json({ error: STATE_ERROR });
  }
  if (!title) {
    return res.status(400).json({ error: "Title must not be empty." });
  }
  if (!body.trim()) {
    return res.status(400).json({ error: "Body must not be empty." });
  }
  if (epicId !== null && !UUID_RE.test(epicId)) {
    return res.status(400).json({ error: "Invalid epic id." });
  }

  try {
    if (!(await teamExists(teamId))) {
      return res.status(400).json({ error: "The selected team does not exist." });
    }
    if (epicId !== null && !(await epicBelongsToTeam(epicId, teamId))) {
      return res.status(400).json({
        error: "The selected epic does not belong to the chosen team.",
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO tickets (team_id, type, state, epic_id, title, body, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [teamId, type, state, epicId, title, body, req.user.id]
    );
    return res.status(201).json(toTicket(rows[0]));
  } catch (err) {
    console.error("Create ticket error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// PATCH /tickets/:id — edit type, team, epic, title, body, state.
router.patch("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Ticket not found." });
  }

  try {
    const current = (
      await pool.query("SELECT * FROM tickets WHERE id = $1", [id])
    ).rows[0];
    if (!current) {
      return res.status(404).json({ error: "Ticket not found." });
    }

    // Build target values: use the provided value, or keep the current one.
    let targetTeam = current.team_id;
    if (req.body?.teamId !== undefined) {
      if (typeof req.body.teamId !== "string" || !UUID_RE.test(req.body.teamId)) {
        return res.status(400).json({ error: "A valid team is required." });
      }
      targetTeam = req.body.teamId;
    }

    let targetType = current.type;
    if (req.body?.type !== undefined) {
      if (!TYPES.includes(req.body.type)) {
        return res.status(400).json({ error: TYPE_ERROR });
      }
      targetType = req.body.type;
    }

    let targetState = current.state;
    if (req.body?.state !== undefined) {
      if (!STATES.includes(req.body.state)) {
        return res.status(400).json({ error: STATE_ERROR });
      }
      targetState = req.body.state;
    }

    let targetTitle = current.title;
    if (req.body?.title !== undefined) {
      const trimmed =
        typeof req.body.title === "string" ? req.body.title.trim() : "";
      if (!trimmed) {
        return res.status(400).json({ error: "Title must not be empty." });
      }
      targetTitle = trimmed;
    }

    let targetBody = current.body;
    if (req.body?.body !== undefined) {
      const value = typeof req.body.body === "string" ? req.body.body : "";
      if (!value.trim()) {
        return res.status(400).json({ error: "Body must not be empty." });
      }
      targetBody = value;
    }

    // Epic handling, including the team-change rule.
    const epicProvided = req.body?.epicId !== undefined;
    let targetEpic;
    if (epicProvided) {
      targetEpic = req.body.epicId === null ? null : req.body.epicId;
      if (targetEpic !== null && !UUID_RE.test(targetEpic)) {
        return res.status(400).json({ error: "Invalid epic id." });
      }
    } else {
      targetEpic = current.epic_id;
    }
    // If the team changes and no new epic was given, drop the stale epic.
    if (!epicProvided && targetTeam !== current.team_id) {
      targetEpic = null;
    }

    // The new team must exist (only need to check when it actually changed).
    if (targetTeam !== current.team_id && !(await teamExists(targetTeam))) {
      return res.status(400).json({ error: "The selected team does not exist." });
    }
    // A chosen epic must belong to the ticket's (target) team.
    if (targetEpic !== null && !(await epicBelongsToTeam(targetEpic, targetTeam))) {
      return res.status(400).json({
        error: "The selected epic does not belong to the ticket's team.",
      });
    }

    // Did anything actually change? If not, do not advance modified_at.
    const changed =
      targetTeam !== current.team_id ||
      targetType !== current.type ||
      targetState !== current.state ||
      (targetEpic || null) !== (current.epic_id || null) ||
      targetTitle !== current.title ||
      targetBody !== current.body;

    if (!changed) {
      return res.json(toTicket(current));
    }

    const { rows } = await pool.query(
      `UPDATE tickets
          SET team_id = $1, type = $2, state = $3, epic_id = $4,
              title = $5, body = $6, modified_at = now()
        WHERE id = $7
        RETURNING *`,
      [targetTeam, targetType, targetState, targetEpic, targetTitle, targetBody, id]
    );
    return res.json(toTicket(rows[0]));
  } catch (err) {
    console.error("Update ticket error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// ---------------------------------------------------------------------------
// Comments. These endpoints only touch the `comments` table and never update
// the ticket, so adding or deleting a comment does NOT change the ticket's
// modified_at (and therefore does not affect board ordering).
// ---------------------------------------------------------------------------

function toComment(row) {
  return {
    id: row.id,
    ticketId: row.ticket_id,
    authorId: row.author_id,
    authorEmail: row.author_email,
    body: row.body,
    createdAt: row.created_at,
  };
}

// GET /tickets/:id/comments — list a ticket's comments, oldest first.
router.get("/:id/comments", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Ticket not found." });
  }
  try {
    const ticket = await pool.query("SELECT id FROM tickets WHERE id = $1", [id]);
    if (ticket.rows.length === 0) {
      return res.status(404).json({ error: "Ticket not found." });
    }
    const { rows } = await pool.query(
      `SELECT c.id, c.ticket_id, c.author_id, c.body, c.created_at, u.email AS author_email
         FROM comments c
         JOIN users u ON u.id = c.author_id
        WHERE c.ticket_id = $1
        ORDER BY c.created_at ASC`,
      [id]
    );
    return res.json(rows.map(toComment));
  } catch (err) {
    console.error("List comments error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// POST /tickets/:id/comments — add a comment (author = current user).
router.post("/:id/comments", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Ticket not found." });
  }
  const body = typeof req.body?.body === "string" ? req.body.body : "";
  if (!body.trim()) {
    return res.status(400).json({ error: "Comment must not be empty." });
  }
  try {
    const ticket = await pool.query("SELECT id FROM tickets WHERE id = $1", [id]);
    if (ticket.rows.length === 0) {
      return res.status(404).json({ error: "Ticket not found." });
    }
    const { rows } = await pool.query(
      "INSERT INTO comments (ticket_id, author_id, body) VALUES ($1, $2, $3) RETURNING id, ticket_id, author_id, body, created_at",
      [id, req.user.id, body]
    );
    // The author is the current user, so we already know the email.
    return res
      .status(201)
      .json(toComment({ ...rows[0], author_email: req.user.email }));
  } catch (err) {
    console.error("Create comment error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// DELETE /tickets/:id/comments/:commentId — delete your own comment.
router.delete("/:id/comments/:commentId", async (req, res) => {
  const { id, commentId } = req.params;
  if (!UUID_RE.test(id) || !UUID_RE.test(commentId)) {
    return res.status(404).json({ error: "Comment not found." });
  }
  try {
    const { rows } = await pool.query(
      "SELECT author_id, ticket_id FROM comments WHERE id = $1",
      [commentId]
    );
    const comment = rows[0];
    if (!comment || comment.ticket_id !== id) {
      return res.status(404).json({ error: "Comment not found." });
    }
    if (comment.author_id !== req.user.id) {
      return res
        .status(403)
        .json({ error: "You can only delete your own comments." });
    }
    await pool.query("DELETE FROM comments WHERE id = $1", [commentId]);
    return res.status(204).send();
  } catch (err) {
    console.error("Delete comment error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

// DELETE /tickets/:id — delete a ticket (its comments cascade in the DB).
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  if (!UUID_RE.test(id)) {
    return res.status(404).json({ error: "Ticket not found." });
  }
  try {
    const { rowCount } = await pool.query("DELETE FROM tickets WHERE id = $1", [id]);
    if (rowCount === 0) {
      return res.status(404).json({ error: "Ticket not found." });
    }
    return res.status(204).send();
  } catch (err) {
    console.error("Delete ticket error:", err);
    return res
      .status(500)
      .json({ error: "Something went wrong. Please try again later." });
  }
});

export default router;
