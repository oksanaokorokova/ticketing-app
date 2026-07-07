-- Migration 002: sessions.
-- One row per active login. The session id is a long random string stored
-- in an httpOnly cookie on the client. Deleting a user removes their
-- sessions (CASCADE). This table starts empty on a fresh database.

CREATE TABLE sessions (
    id         TEXT PRIMARY KEY,                                  -- random, unguessable session id
    user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX sessions_user_id_idx    ON sessions (user_id);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);
