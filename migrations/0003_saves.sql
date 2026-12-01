-- Boards saved to an account: ten per person, private, editable in place.
CREATE TABLE IF NOT EXISTS saves (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  title TEXT NOT NULL,
  sketch TEXT NOT NULL,
  parts TEXT NOT NULL,
  part_count INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS saves_by_owner ON saves (owner, updated_at DESC);
