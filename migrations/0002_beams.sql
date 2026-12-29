CREATE TABLE IF NOT EXISTS beams (
  pin TEXT PRIMARY KEY,
  host_token TEXT NOT NULL,
  pub_key TEXT NOT NULL,
  device_name TEXT NOT NULL DEFAULT 'Screen',
  payload TEXT,
  signals TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_beams_expires ON beams(expires_at);
