import { useEffect, useState } from "react";
import { useParams, useNavigate, useOutletContext } from "react-router-dom";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

const TYPES = ["bug", "feature", "fix"];
const STATES = [
  { value: "new", label: "New" },
  { value: "ready_for_implementation", label: "Ready for implementation" },
  { value: "in_progress", label: "In progress" },
  { value: "ready_for_acceptance", label: "Ready for acceptance" },
  { value: "done", label: "Done" },
];

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useOutletContext();
  const { feedback, showError, showSuccess, clear, bindInput } = useFeedback();

  const [ticket, setTicket] = useState(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error | notfound

  const [teams, setTeams] = useState([]);
  const [epics, setEpics] = useState([]);

  // Edit form fields.
  const [fType, setFType] = useState("bug");
  const [fState, setFState] = useState("new");
  const [fTeamId, setFTeamId] = useState("");
  const [fEpicId, setFEpicId] = useState("");
  const [fTitle, setFTitle] = useState("");
  const [fBody, setFBody] = useState("");

  const [confirmDelete, setConfirmDelete] = useState(false);

  // Comments.
  const [comments, setComments] = useState([]);
  const [commentsStatus, setCommentsStatus] = useState("loading");
  const [newComment, setNewComment] = useState("");

  async function loadTeams() {
    const res = await apiFetch("/teams");
    if (res.ok) setTeams(res.data);
  }

  async function loadEpics(teamId) {
    if (!teamId) {
      setEpics([]);
      return;
    }
    const res = await apiFetch(`/epics?teamId=${teamId}`);
    if (res.ok) setEpics(res.data);
  }

  async function loadTicket() {
    setStatus("loading");
    try {
      const res = await apiFetch(`/tickets/${id}`);
      if (res.status === 404) {
        setStatus("notfound");
        return;
      }
      if (!res.ok) {
        setStatus("error");
        return;
      }
      const t = res.data;
      setTicket(t);
      setFType(t.type);
      setFState(t.state);
      setFTeamId(t.teamId);
      setFEpicId(t.epicId || "");
      setFTitle(t.title);
      setFBody(t.body);
      setStatus("ready");
      loadEpics(t.teamId);
    } catch {
      setStatus("error");
    }
  }

  async function loadComments() {
    setCommentsStatus("loading");
    try {
      const res = await apiFetch(`/tickets/${id}/comments`);
      if (res.ok) {
        setComments(res.data);
        setCommentsStatus("ready");
      } else {
        setCommentsStatus("error");
      }
    } catch {
      setCommentsStatus("error");
    }
  }

  useEffect(() => {
    loadTeams();
    loadTicket();
    loadComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Changing the team in the form reloads that team's epics and clears the
  // selected epic (an epic must belong to the ticket's team).
  function handleTeamChange(event) {
    clear();
    const newTeamId = event.target.value;
    setFTeamId(newTeamId);
    setFEpicId("");
    loadEpics(newTeamId);
  }

  async function handleSave(event) {
    event.preventDefault();
    clear();
    try {
      const res = await apiFetch(`/tickets/${id}`, {
        method: "PATCH",
        body: {
          type: fType,
          state: fState,
          teamId: fTeamId,
          epicId: fEpicId === "" ? null : fEpicId,
          title: fTitle,
          body: fBody,
        },
      });
      if (res.ok) {
        const t = res.data;
        setTicket((prev) => ({ ...t, createdByEmail: prev?.createdByEmail }));
        setFEpicId(t.epicId || "");
        showSuccess("Ticket updated.");
      } else {
        showError(res.data?.error || "Could not update the ticket.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  async function handleDelete() {
    clear();
    try {
      const res = await apiFetch(`/tickets/${id}`, { method: "DELETE" });
      if (res.ok) {
        navigate("/board");
      } else {
        setConfirmDelete(false);
        showError(res.data?.error || "Could not delete the ticket.");
      }
    } catch {
      setConfirmDelete(false);
      showError("Network error. Please try again.");
    }
  }

  async function handleAddComment(event) {
    event.preventDefault();
    clear();
    try {
      const res = await apiFetch(`/tickets/${id}/comments`, {
        method: "POST",
        body: { body: newComment },
      });
      if (res.ok) {
        setNewComment("");
        showSuccess("Comment added.");
        loadComments();
      } else {
        showError(res.data?.error || "Could not add the comment.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  async function handleDeleteComment(commentId) {
    clear();
    try {
      const res = await apiFetch(`/tickets/${id}/comments/${commentId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        showSuccess("Comment deleted.");
        loadComments();
      } else {
        showError(res.data?.error || "Could not delete the comment.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  return (
    <div>
      <div className="back-link">
        <button type="button" className="secondary" onClick={() => navigate("/board")}>
          ← Back to board
        </button>
      </div>

      <MessageBanner feedback={feedback} />

      {status === "loading" && <p className="muted">Loading ticket…</p>}
      {status === "notfound" && <p className="muted">Ticket not found.</p>}
      {status === "error" && (
        <div>
          <div className="message error">Failed to load the ticket.</div>
          <button type="button" className="secondary" onClick={loadTicket}>
            Retry
          </button>
        </div>
      )}

      {status === "ready" && ticket && (
        <>
          <h2>Ticket</h2>

          {/* Read-only metadata */}
          <div className="card detail-meta">
            <div className="small muted">Created by: {ticket.createdByEmail}</div>
            <div className="small muted">Created at: {formatDate(ticket.createdAt)}</div>
            <div className="small muted">Modified at: {formatDate(ticket.modifiedAt)}</div>
            <div className="small muted">ID: {ticket.id}</div>
          </div>

          {/* Edit form */}
          <form onSubmit={handleSave} className="card">
            <label>
              Team
              <select value={fTeamId} onChange={handleTeamChange}>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Type
              <select value={fType} onChange={bindInput(setFType)}>
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select value={fState} onChange={bindInput(setFState)}>
                {STATES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Epic (optional)
              <select value={fEpicId} onChange={bindInput(setFEpicId)}>
                <option value="">No epic</option>
                {epics.map((epic) => (
                  <option key={epic.id} value={epic.id}>
                    {epic.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Title
              <input type="text" value={fTitle} onChange={bindInput(setFTitle)} required />
            </label>
            <label>
              Body
              <textarea value={fBody} onChange={bindInput(setFBody)} required />
            </label>
            <button type="submit">Save changes</button>
          </form>

          {/* Delete */}
          <div className="card">
            {confirmDelete ? (
              <div className="row-actions">
                <span className="team-name">Delete this ticket?</span>
                <button type="button" className="small danger" onClick={handleDelete}>
                  Confirm
                </button>
                <button
                  type="button"
                  className="small secondary"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  clear();
                  setConfirmDelete(true);
                }}
              >
                Delete ticket
              </button>
            )}
          </div>

          {/* Comments */}
          <h3>Comments</h3>

          {commentsStatus === "loading" && <p className="muted">Loading comments…</p>}
          {commentsStatus === "error" && (
            <div className="message error">Failed to load comments.</div>
          )}
          {commentsStatus === "ready" && comments.length === 0 && (
            <p className="muted">No comments yet.</p>
          )}
          {commentsStatus === "ready" && comments.length > 0 && (
            <ul className="comment-list">
              {comments.map((comment) => (
                <li key={comment.id} className="comment">
                  <div className="comment-head">
                    <span>{comment.authorEmail}</span>
                    <span>{formatDate(comment.createdAt)}</span>
                  </div>
                  <div className="comment-body">{comment.body}</div>
                  {comment.authorId === user?.id && (
                    <div className="row-actions" style={{ marginTop: 6 }}>
                      <button
                        type="button"
                        className="small secondary"
                        onClick={() => handleDeleteComment(comment.id)}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={handleAddComment} className="card">
            <label>
              Add a comment
              <textarea
                value={newComment}
                onChange={bindInput(setNewComment)}
                required
              />
            </label>
            <button type="submit">Add comment</button>
          </form>
        </>
      )}
    </div>
  );
}
