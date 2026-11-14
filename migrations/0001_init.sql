-- Advisor chief of staff starter: shared state for one practice, walled by client.
-- Every client-scoped row carries client_id. No tool ever accepts client_id from the caller;
-- the Worker derives it from the credential in the connector URL.

CREATE TABLE clients (
  id         INTEGER PRIMARY KEY,
  slug       TEXT NOT NULL UNIQUE,          -- e.g. client-alpha
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- One credential per client connector. Only the SHA-256 hash is stored.
CREATE TABLE credentials (
  token_hash TEXT PRIMARY KEY,
  client_id  INTEGER NOT NULL REFERENCES clients(id),
  label      TEXT,
  revoked    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Commitments and follow-ups: who owes what, by when, and where it came from.
CREATE TABLE open_items (
  id         INTEGER PRIMARY KEY,
  client_id  INTEGER NOT NULL REFERENCES clients(id),
  title      TEXT NOT NULL,
  owner      TEXT NOT NULL,                 -- a person, never a seat
  due        TEXT,                          -- YYYY-MM-DD
  status     TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','dropped')),
  source     TEXT NOT NULL,                 -- where it was said or written
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_open_items_client ON open_items(client_id, status);

-- Append-only log. A correction is a new event naming the one it replaces.
CREATE TABLE events (
  id         INTEGER PRIMARY KEY,
  client_id  INTEGER NOT NULL REFERENCES clients(id),
  ts         TEXT NOT NULL DEFAULT (datetime('now')),
  actor      TEXT NOT NULL,                 -- person or seat name
  type       TEXT NOT NULL,                 -- decision, status, obligation, fact, correction
  statement  TEXT NOT NULL,
  source     TEXT NOT NULL,
  replaces   INTEGER REFERENCES events(id)
);
CREATE INDEX idx_events_client ON events(client_id, ts);

-- Every seat run states what full coverage was and what it actually processed.
CREATE TABLE runs (
  id         INTEGER PRIMARY KEY,
  client_id  INTEGER NOT NULL REFERENCES clients(id),
  seat       TEXT NOT NULL,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at TEXT,
  expected   INTEGER,                       -- e.g. meetings on the calendar
  processed  INTEGER,                       -- e.g. meetings captured
  status     TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running','ok','short','failed')),
  note       TEXT
);

-- The tag loop: every output a human saw, marked used, edited or ignored.
CREATE TABLE feedback (
  id         INTEGER PRIMARY KEY,
  client_id  INTEGER NOT NULL REFERENCES clients(id),
  run_id     INTEGER REFERENCES runs(id),
  output_ref TEXT NOT NULL,                 -- draft id, page link, or short label
  tag        TEXT NOT NULL CHECK (tag IN ('used','edited','ignored')),
  ts         TEXT NOT NULL DEFAULT (datetime('now'))
);
