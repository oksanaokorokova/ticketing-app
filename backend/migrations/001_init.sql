-- Migration 001: initial schema.
-- Creates all six tables with their constraints. Applied automatically
-- on backend startup by src/migrate.js. Contains structure only; no data.

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email          TEXT NOT NULL,
    password_hash  TEXT NOT NULL,
    email_verified BOOLEAN NOT NULL DEFAULT false,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    modified_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Email must be unique case-insensitively: "Anna@x.ru" == "anna@x.ru".
CREATE UNIQUE INDEX users_email_lower_idx ON users (lower(email));

-- ---------------------------------------------------------------------------
-- email_verification_tokens
-- ---------------------------------------------------------------------------
CREATE TABLE email_verification_tokens (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token      TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at    TIMESTAMPTZ,               -- NULL until the token is used (single-use)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX evt_user_id_idx ON email_verification_tokens (user_id);

-- ---------------------------------------------------------------------------
-- teams
-- ---------------------------------------------------------------------------
CREATE TABLE teams (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name        TEXT NOT NULL CHECK (btrim(name) <> ''),  -- non-empty after trim
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    modified_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Team name unique case-insensitively.
CREATE UNIQUE INDEX teams_name_lower_idx ON teams (lower(name));

-- ---------------------------------------------------------------------------
-- epics
-- ---------------------------------------------------------------------------
CREATE TABLE epics (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- RESTRICT: a team cannot be deleted while it still has epics.
    team_id     UUID NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
    title       TEXT NOT NULL CHECK (btrim(title) <> ''),
    description TEXT,                       -- optional
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    modified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Needed so a ticket can reference (epic_id, team_id) together and thereby
    -- guarantee the epic belongs to the same team as the ticket.
    UNIQUE (id, team_id)
);

CREATE INDEX epics_team_id_idx ON epics (team_id);

-- ---------------------------------------------------------------------------
-- tickets
-- ---------------------------------------------------------------------------
CREATE TABLE tickets (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- RESTRICT: a team cannot be deleted while it still has tickets.
    team_id     UUID NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
    epic_id     UUID,                       -- optional link to an epic
    type        TEXT NOT NULL CHECK (type IN ('bug', 'feature', 'fix')),
    state       TEXT NOT NULL DEFAULT 'new' CHECK (state IN (
                    'new',
                    'ready_for_implementation',
                    'in_progress',
                    'ready_for_acceptance',
                    'done'
                )),
    title       TEXT NOT NULL CHECK (btrim(title) <> ''),
    body        TEXT NOT NULL CHECK (btrim(body) <> ''),
    created_by  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    modified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- Composite foreign key: when epic_id is set, the pair (epic_id, team_id)
    -- must match a real epic of the SAME team. When epic_id is NULL the check
    -- is skipped, so "no epic" is allowed.
    -- RESTRICT: an epic cannot be deleted while tickets reference it.
    FOREIGN KEY (epic_id, team_id) REFERENCES epics (id, team_id) ON DELETE RESTRICT
);

-- Indexes to keep a 100+ ticket board responsive.
CREATE INDEX tickets_team_id_idx        ON tickets (team_id);
CREATE INDEX tickets_epic_id_idx        ON tickets (epic_id);
CREATE INDEX tickets_board_order_idx    ON tickets (team_id, state, modified_at DESC);

-- ---------------------------------------------------------------------------
-- comments
-- ---------------------------------------------------------------------------
CREATE TABLE comments (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    -- CASCADE: deleting a ticket also deletes its comments.
    ticket_id  UUID NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author_id  UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    body       TEXT NOT NULL CHECK (btrim(body) <> ''),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX comments_ticket_id_idx ON comments (ticket_id, created_at);
