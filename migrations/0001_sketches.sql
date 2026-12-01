-- Public sketches: the board and the code, as one row.
CREATE TABLE IF NOT EXISTS sketches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  sketch TEXT NOT NULL,
  parts TEXT NOT NULL,
  part_count INTEGER NOT NULL,
  owner TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS sketches_by_date ON sketches (created_at DESC);
