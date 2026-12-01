-- Fixed-window counters: one row per bucket (an IP, a user, a route).
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limits_by_window ON rate_limits (window_start);
