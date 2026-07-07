import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { apiFetch } from "../api.js";
import { useFeedback } from "../hooks/useFeedback.js";
import MessageBanner from "../components/MessageBanner.jsx";

// Canonical state values (API) paired with human-readable labels (UI).
const COLUMNS = [
  { state: "new", label: "New" },
  { state: "ready_for_implementation", label: "Ready for implementation" },
  { state: "in_progress", label: "In progress" },
  { state: "ready_for_acceptance", label: "Ready for acceptance" },
  { state: "done", label: "Done" },
];

const TICKET_TYPES = ["bug", "feature", "fix"];

// Card contents, reused by the draggable card and the drag overlay.
function CardBody({ ticket, epicTitle }) {
  return (
    <>
      <div className="ticket-title">{ticket.title}</div>
      <div className="ticket-meta">
        <span className={`badge type-${ticket.type}`}>{ticket.type}</span>
        {epicTitle && <span className="badge epic">{epicTitle}</span>}
      </div>
    </>
  );
}

function DraggableCard({ ticket, epicTitle }) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: ticket.id });

  const style = {
    transform: transform
      ? `translate(${transform.x}px, ${transform.y}px)`
      : undefined,
    // Hide the original while dragging; the DragOverlay shows the moving copy.
    opacity: isDragging ? 0 : 1,
  };

  // A plain click (no movement) opens the ticket; moving the pointer starts a
  // drag instead (see the sensor's activation distance).
  return (
    <div
      ref={setNodeRef}
      style={style}
      className="ticket-card"
      onClick={() => navigate(`/tickets/${ticket.id}`)}
      {...listeners}
      {...attributes}
    >
      <CardBody ticket={ticket} epicTitle={epicTitle} />
    </div>
  );
}

function Column({ column, tickets, epicMap }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.state });

  return (
    <div
      ref={setNodeRef}
      className={`board-column${isOver ? " over" : ""}`}
    >
      <h3>
        {column.label} <span className="column-count">({tickets.length})</span>
      </h3>
      <div className="card-list">
        {tickets.length === 0 && <p className="muted small">No tickets</p>}
        {tickets.map((ticket) => (
          <DraggableCard
            key={ticket.id}
            ticket={ticket}
            epicTitle={ticket.epicId ? epicMap.get(ticket.epicId) : null}
          />
        ))}
      </div>
    </div>
  );
}

export default function BoardPage() {
  const [teams, setTeams] = useState([]);
  const [teamsStatus, setTeamsStatus] = useState("loading");
  const [selectedTeamId, setSelectedTeamId] = useState("");

  const [tickets, setTickets] = useState([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [loadError, setLoadError] = useState("");

  const [epics, setEpics] = useState([]);

  const [activeId, setActiveId] = useState(null);

  // Board filters (applied client-side).
  const [filterType, setFilterType] = useState(""); // "" = all types
  const [filterEpic, setFilterEpic] = useState(""); // "" = all, "none" = no epic, else epic id
  const [searchText, setSearchText] = useState("");

  // Create-ticket form.
  const [showCreate, setShowCreate] = useState(false);
  const [cType, setCType] = useState("bug");
  const [cTitle, setCTitle] = useState("");
  const [cBody, setCBody] = useState("");
  const [cEpicId, setCEpicId] = useState("");

  const { feedback, showError, showSuccess, clear, bindInput } = useFeedback();

  // A small movement is required before a drag starts, so clicks still work.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const epicMap = useMemo(
    () => new Map(epics.map((e) => [e.id, e.title])),
    [epics]
  );

  // Apply all active filters with AND logic.
  const filteredTickets = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tickets.filter((t) => {
      if (filterType && t.type !== filterType) return false;
      if (filterEpic === "none" && t.epicId) return false;
      if (filterEpic && filterEpic !== "none" && t.epicId !== filterEpic) {
        return false;
      }
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [tickets, filterType, filterEpic, searchText]);

  const filtersActive =
    filterType !== "" || filterEpic !== "" || searchText.trim() !== "";

  function clearFilters() {
    setFilterType("");
    setFilterEpic("");
    setSearchText("");
  }

  async function loadTeams() {
    setTeamsStatus("loading");
    try {
      const res = await apiFetch("/teams");
      if (res.ok) {
        setTeams(res.data);
        setTeamsStatus("ready");
        if (res.data.length > 0) {
          setSelectedTeamId((prev) => prev || res.data[0].id);
        }
      } else {
        setTeamsStatus("error");
      }
    } catch {
      setTeamsStatus("error");
    }
  }

  async function loadTickets() {
    if (!selectedTeamId) return;
    setStatus("loading");
    setLoadError("");
    try {
      const res = await apiFetch(`/tickets?teamId=${selectedTeamId}`);
      if (res.ok) {
        setTickets(res.data);
        setStatus("ready");
      } else {
        setStatus("error");
        setLoadError(res.data?.error || "Failed to load tickets.");
      }
    } catch {
      setStatus("error");
      setLoadError("Network error. Please try again.");
    }
  }

  async function loadEpics() {
    if (!selectedTeamId) return;
    try {
      const res = await apiFetch(`/epics?teamId=${selectedTeamId}`);
      if (res.ok) setEpics(res.data);
    } catch {
      // Epics are only used for labels/selection; ignore load errors here.
    }
  }

  useEffect(() => {
    loadTeams();
  }, []);

  useEffect(() => {
    loadTickets();
    loadEpics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTeamId]);

  function handleTeamChange(event) {
    clear();
    setShowCreate(false);
    clearFilters();
    setSelectedTeamId(event.target.value);
  }

  const activeTicket = activeId
    ? tickets.find((t) => t.id === activeId)
    : null;

  async function handleDragEnd(event) {
    const { active, over } = event;
    setActiveId(null);
    if (!over) return;

    const ticketId = active.id;
    const newState = over.id;
    const ticket = tickets.find((t) => t.id === ticketId);
    if (!ticket || ticket.state === newState) return;

    clear();
    const previous = tickets;

    // Optimistic move: update locally right away.
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { ...t, state: newState, modifiedAt: new Date().toISOString() }
          : t
      )
    );

    try {
      const res = await apiFetch(`/tickets/${ticketId}`, {
        method: "PATCH",
        body: { state: newState },
      });
      if (res.ok) {
        // Replace with the server's authoritative version.
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? res.data : t))
        );
      } else {
        setTickets(previous); // revert
        showError(res.data?.error || "Could not move the ticket.");
      }
    } catch {
      setTickets(previous); // revert
      showError("Network error. The ticket was moved back.");
    }
  }

  async function handleCreate(event) {
    event.preventDefault();
    clear();
    try {
      const res = await apiFetch("/tickets", {
        method: "POST",
        body: {
          teamId: selectedTeamId,
          type: cType,
          title: cTitle,
          body: cBody,
          epicId: cEpicId === "" ? null : cEpicId,
        },
      });
      if (res.ok) {
        setCTitle("");
        setCBody("");
        setCEpicId("");
        setShowCreate(false);
        showSuccess("Ticket created.");
        loadTickets();
      } else {
        showError(res.data?.error || "Could not create the ticket.");
      }
    } catch {
      showError("Network error. Please try again.");
    }
  }

  // No teams yet: prompt to create one.
  if (teamsStatus === "ready" && teams.length === 0) {
    return (
      <div>
        <h2>Board</h2>
        <div className="card">
          <p className="muted">
            You need a team before using the board.{" "}
            <Link to="/teams">Create a team first</Link>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2>Board</h2>

      <MessageBanner feedback={feedback} />

      <div className="board-toolbar">
        <label className="small muted" htmlFor="team-select">
          Team
        </label>
        <select id="team-select" value={selectedTeamId} onChange={handleTeamChange}>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <button type="button" onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? "Close" : "New ticket"}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} className="card">
          <label>
            Type
            <select value={cType} onChange={bindInput(setCType)}>
              {TICKET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label>
            Title
            <input
              type="text"
              value={cTitle}
              onChange={bindInput(setCTitle)}
              required
            />
          </label>
          <label>
            Body
            <textarea value={cBody} onChange={bindInput(setCBody)} required />
          </label>
          <label>
            Epic (optional)
            <select value={cEpicId} onChange={bindInput(setCEpicId)}>
              <option value="">No epic</option>
              {epics.map((epic) => (
                <option key={epic.id} value={epic.id}>
                  {epic.title}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Create ticket</button>
        </form>
      )}

      {status === "loading" && <p className="muted">Loading tickets…</p>}

      {status === "error" && (
        <div>
          <div className="message error">{loadError}</div>
          <button type="button" className="secondary" onClick={loadTickets}>
            Retry
          </button>
        </div>
      )}

      {status === "ready" && (
        <>
          <div className="board-filters">
            <label className="small muted">
              Type
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
              >
                <option value="">All types</option>
                {TICKET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="small muted">
              Epic
              <select
                value={filterEpic}
                onChange={(e) => setFilterEpic(e.target.value)}
              >
                <option value="">All epics</option>
                <option value="none">No epic</option>
                {epics.map((epic) => (
                  <option key={epic.id} value={epic.id}>
                    {epic.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="small muted">
              Search title
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Search…"
              />
            </label>
            <button
              type="button"
              className="secondary"
              onClick={clearFilters}
              disabled={!filtersActive}
            >
              Clear filters
            </button>
          </div>

          {filteredTickets.length === 0 && tickets.length > 0 && (
            <p className="muted">No tickets match the current filters.</p>
          )}

          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={(event) => setActiveId(event.active.id)}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className="board">
              {COLUMNS.map((column) => {
                const colTickets = filteredTickets
                  .filter((t) => t.state === column.state)
                  .sort(
                    (a, b) => new Date(b.modifiedAt) - new Date(a.modifiedAt)
                  );
                return (
                  <Column
                    key={column.state}
                    column={column}
                    tickets={colTickets}
                    epicMap={epicMap}
                  />
                );
              })}
            </div>

            <DragOverlay>
              {activeTicket ? (
                <div className="ticket-card">
                  <CardBody
                    ticket={activeTicket}
                    epicTitle={
                      activeTicket.epicId
                        ? epicMap.get(activeTicket.epicId)
                        : null
                    }
                  />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        </>
      )}
    </div>
  );
}
