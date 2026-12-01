-- A published board can carry a note, and can be edited after it goes up.
ALTER TABLE sketches ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE sketches ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';

UPDATE sketches SET updated_at = created_at WHERE updated_at = '';
