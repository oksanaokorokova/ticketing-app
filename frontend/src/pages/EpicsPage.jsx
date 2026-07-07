import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

export default function EpicsPage() {
  const [teams, setTeams] = useState([]);
  const [teamsStatus, setTeamsStatus] = useState("loading"); // loading | ready | error

  const [epics, setEpics] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");

  const [filterTeamId, setFilterTeamId] = useState(""); // "" = all teams

  // Create form.
  const [newTeamId, setNewTeamId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDescription, setNewDescription] = useState("");

  // Inline edit.
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [editingDescription, setEditingDescription] = useState("");

  // Inline delete confirmation + epics known to be undeletable (referenced).
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [undeletable, setUndeletable] = useState(new Set());

  const { feedback, showError, showSuccess, clear, bindInput } = useFeedback();

  function teamName(teamId) {
    return teams.find((t) => t.id === teamId)?.name || "Unknown team";
  }

  async function loadTeams() {
    setTeamsStatus("loading");
    try {
      const res = await apiFetch("/teams");
      if (res.ok) {
        setTeams(res.data);
        setTeamsStatus("ready");
      } else {
        setTeamsStatus("error");
      }
    } catch {
      setTeamsStatus("error");
    }
  }

  async function loadEpics() {
    setStatus("loading");
    setLoadError("");
    try {
      const path = filterTeamId ? `/epics?teamId=${filterTeamId}` : "/epics";
      const res = await apiFetch(path);
      if (res.ok) {
        setEpics(res.data);
        setStatus("ready");
      } else {
        setStatus("error");
        setLoadError(res.data?.error || "Failed to load epics.");
      }
    } catch {
      setStatus("error");
      setLoadError("Network error. Please try again.");
    }
  }

  useEffect(() => {
    loadTeams();
  }, []);

  useEffect(() => {
    loadEpics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterTeamId]);

  async function handleCreate(event) {
    event.preventDefault();
    clear();
    try {
      const res = await apiFetch("/epics", {
        method: "POST",
        body: {
          teamId: newTeamId,
          title: newTitle,
          description: newDescription,
        },
      });
      if (res.ok) {
        setNewTitle("");
        setNewDescription("");
        showSuccess("Epic created.");
        loadEpics();
      } else {
        showError(res.data?.error || "Could not create the epic.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  function startEdit(epic) {
    clear();
    setConfirmDeleteId(null);
    setEditingId(epic.id);
    setEditingTitle(epic.title);
    setEditingDescription(epic.description || "");
  }

  function cancelEdit() {
    clear();
    setEditingId(null);
  }

  async function handleSaveEdit(id) {
    clear();
    try {
      // Team is intentionally not sent — it cannot be changed.
      const res = await apiFetch(`/epics/${id}`, {
        method: "PATCH",
        body: { title: editingTitle, description: editingDescription },
      });
      if (res.ok) {
        setEditingId(null);
        showSuccess("Epic updated.");
        loadEpics();
      } else {
        showError(res.data?.error || "Could not update the epic.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  function openDelete(id) {
    clear();
    setEditingId(null);
    setConfirmDeleteId(id);
  }

  function cancelDelete() {
    clear();
    setConfirmDeleteId(null);
  }

  async function handleDelete(id) {
    clear();
    try {
      const res = await apiFetch(`/epics/${id}`, { method: "DELETE" });
      if (res.ok) {
        setConfirmDeleteId(null);
        showSuccess("Epic deleted.");
        loadEpics();
      } else if (res.status === 409) {
        setConfirmDeleteId(null);
        setUndeletable((prev) => new Set(prev).add(id));
        showError(
          res.data?.error ||
            "This epic cannot be deleted while tickets still reference it."
        );
      } else {
        setConfirmDeleteId(null);
        showError(res.data?.error || "Could not delete the epic.");
      }
    } catch {
      setConfirmDeleteId(null);
      showError("Network error. Please try again.");
    }
  }

  function handleFilterChange(event) {
    clear();
    setFilterTeamId(event.target.value);
  }

  return (
    <div>
      <h2>Epics</h2>

      <MessageBanner feedback={feedback} />

      {/* Create form, or a hint when there are no teams yet. */}
      {teamsStatus === "ready" && teams.length === 0 ? (
        <div className="card">
          <p className="muted">
            You need a team before creating epics.{" "}
            <Link to="/teams">Create a team first</Link>.
          </p>
        </div>
      ) : (
        <form onSubmit={handleCreate} className="card">
          <label>
            Team
            <select
              value={newTeamId}
              onChange={bindInput(setNewTeamId)}
              required
            >
              <option value="">Select a team…</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Title
            <input
              type="text"
              value={newTitle}
              onChange={bindInput(setNewTitle)}
              required
            />
          </label>
          <label>
            Description (optional)
            <textarea
              value={newDescription}
              onChange={bindInput(setNewDescription)}
            />
          </label>
          <button type="submit">Create epic</button>
        </form>
      )}

      {/* Filter by team */}
      <div className="filter-row">
        <label className="small muted" htmlFor="team-filter">
          Filter by team
        </label>
        <select id="team-filter" value={filterTeamId} onChange={handleFilterChange}>
          <option value="">All teams</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </div>

      {status === "loading" && <p className="muted">Loading epics…</p>}

      {status === "error" && (
        <div>
          <div className="message error">{loadError}</div>
          <button type="button" className="secondary" onClick={loadEpics}>
            Retry
          </button>
        </div>
      )}

      {status === "ready" && epics.length === 0 && (
        <p className="muted">No epics yet.</p>
      )}

      {status === "ready" && epics.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Title</th>
              <th className="num">Tickets</th>
              <th>Modified</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {epics.map((epic) => {
              const isEditing = editingId === epic.id;
              const isConfirmingDelete = confirmDeleteId === epic.id;
              const cannotDelete =
                epic.ticketCount > 0 || undeletable.has(epic.id);

              if (isEditing) {
                return (
                  <tr key={epic.id}>
                    <td colSpan={4}>
                      <div className="small muted">
                        Team: {teamName(epic.teamId)}
                      </div>
                      <label>
                        Title
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={bindInput(setEditingTitle)}
                        />
                      </label>
                      <label>
                        Description (optional)
                        <textarea
                          value={editingDescription}
                          onChange={bindInput(setEditingDescription)}
                        />
                      </label>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="small"
                          onClick={() => handleSaveEdit(epic.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="small secondary"
                          onClick={cancelEdit}
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }

              return (
                <tr key={epic.id}>
                  <td>
                    <div className="epic-title">{epic.title}</div>
                    {epic.description && (
                      <div className="epic-desc-inline">{epic.description}</div>
                    )}
                  </td>
                  <td className="num">{epic.ticketCount}</td>
                  <td>{formatDate(epic.modifiedAt)}</td>
                  <td className="actions-cell">
                    {isConfirmingDelete ? (
                      <div className="row-actions">
                        <span className="small">Delete?</span>
                        <button
                          type="button"
                          className="small danger"
                          onClick={() => handleDelete(epic.id)}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="small secondary"
                          onClick={cancelDelete}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="small secondary"
                          onClick={() => startEdit(epic)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="small danger"
                          disabled={cannotDelete}
                          title={
                            cannotDelete
                              ? "Cannot delete: tickets still reference this epic"
                              : undefined
                          }
                          onClick={() => openDelete(epic.id)}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
