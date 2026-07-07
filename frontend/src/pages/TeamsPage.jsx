import { useEffect, useState } from "react";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

function formatDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

export default function TeamsPage() {
  const [teams, setTeams] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");

  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [undeletable, setUndeletable] = useState(new Set());

  const { feedback, showError, showSuccess, clear, bindInput } = useFeedback();

  async function loadTeams() {
    setStatus("loading");
    setLoadError("");
    try {
      const res = await apiFetch("/teams");
      if (res.ok) {
        setTeams(res.data);
        setStatus("ready");
      } else {
        setStatus("error");
        setLoadError(res.data?.error || "Failed to load teams.");
      }
    } catch {
      setStatus("error");
      setLoadError("Network error. Please try again.");
    }
  }

  useEffect(() => {
    loadTeams();
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    clear();
    try {
      const res = await apiFetch("/teams", {
        method: "POST",
        body: { name: newName },
      });
      if (res.ok) {
        setNewName("");
        showSuccess("Team created.");
        loadTeams();
      } else {
        showError(res.data?.error || "Could not create the team.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  function startEdit(team) {
    clear();
    setConfirmDeleteId(null);
    setEditingId(team.id);
    setEditingName(team.name);
  }

  function cancelEdit() {
    clear();
    setEditingId(null);
  }

  async function handleRename(id) {
    clear();
    try {
      const res = await apiFetch(`/teams/${id}`, {
        method: "PATCH",
        body: { name: editingName },
      });
      if (res.ok) {
        setEditingId(null);
        showSuccess("Team renamed.");
        loadTeams();
      } else {
        showError(res.data?.error || "Could not rename the team.");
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
      const res = await apiFetch(`/teams/${id}`, { method: "DELETE" });
      if (res.ok) {
        setConfirmDeleteId(null);
        showSuccess("Team deleted.");
        loadTeams();
      } else if (res.status === 409) {
        setConfirmDeleteId(null);
        setUndeletable((prev) => new Set(prev).add(id));
        showError(
          res.data?.error ||
            "This team cannot be deleted while it still contains epics or tickets."
        );
      } else {
        setConfirmDeleteId(null);
        showError(res.data?.error || "Could not delete the team.");
      }
    } catch {
      setConfirmDeleteId(null);
      showError("Network error. Please try again.");
    }
  }

  return (
    <div>
      <h2>Teams</h2>

      <MessageBanner feedback={feedback} />

      <form onSubmit={handleCreate} className="card">
        <label>
          New team name
          <input
            type="text"
            value={newName}
            onChange={bindInput(setNewName)}
            required
          />
        </label>
        <button type="submit">Create team</button>
      </form>

      {status === "loading" && <p className="muted">Loading teams…</p>}

      {status === "error" && (
        <div>
          <div className="message error">{loadError}</div>
          <button type="button" className="secondary" onClick={loadTeams}>
            Retry
          </button>
        </div>
      )}

      {status === "ready" && teams.length === 0 && (
        <p className="muted">No teams yet. Create your first team above.</p>
      )}

      {status === "ready" && teams.length > 0 && (
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th className="num">Tickets</th>
              <th className="num">Epics</th>
              <th>Modified</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((team) => {
              const isEditing = editingId === team.id;
              const isConfirmingDelete = confirmDeleteId === team.id;
              const cannotDelete =
                team.ticketCount > 0 ||
                team.epicCount > 0 ||
                undeletable.has(team.id);

              return (
                <tr key={team.id}>
                  <td>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingName}
                        onChange={bindInput(setEditingName)}
                      />
                    ) : (
                      team.name
                    )}
                  </td>
                  <td className="num">{team.ticketCount}</td>
                  <td className="num">{team.epicCount}</td>
                  <td>{formatDate(team.modifiedAt)}</td>
                  <td className="actions-cell">
                    {isEditing ? (
                      <div className="row-actions">
                        <button
                          type="button"
                          className="small"
                          onClick={() => handleRename(team.id)}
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
                    ) : isConfirmingDelete ? (
                      <div className="row-actions">
                        <span className="small">Delete?</span>
                        <button
                          type="button"
                          className="small danger"
                          onClick={() => handleDelete(team.id)}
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
                          onClick={() => startEdit(team)}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="small danger"
                          disabled={cannotDelete}
                          title={
                            cannotDelete
                              ? "Cannot delete: the team still has epics or tickets"
                              : undefined
                          }
                          onClick={() => openDelete(team.id)}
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
