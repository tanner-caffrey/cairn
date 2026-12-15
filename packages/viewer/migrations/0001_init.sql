-- Cairn D1 initial schema
-- Stores OAuth state/sessions/locks (kv_store), short URLs, cross-repo discovery
-- indexes, privacy-preserving view counts, and moderation blocklist/reports.

CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_kv_store_expires_at ON kv_store (expires_at);

CREATE TABLE IF NOT EXISTS short_codes (
  code TEXT PRIMARY KEY,
  cairn_uri TEXT NOT NULL UNIQUE,
  creator_did TEXT NOT NULL,
  creator_handle TEXT NOT NULL,
  cairn_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_short_codes_creator_did ON short_codes (creator_did);

CREATE TABLE IF NOT EXISTS discovery_cairns (
  uri TEXT PRIMARY KEY,
  did TEXT NOT NULL,
  handle TEXT NOT NULL,
  name TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  tags_json TEXT,
  visibility TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discovery_cairns_visibility_created
  ON discovery_cairns (visibility, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovery_cairns_did
  ON discovery_cairns (did);

CREATE TABLE IF NOT EXISTS discovery_tokens (
  token_uri TEXT PRIMARY KEY,
  cairn_uri TEXT NOT NULL,
  indexed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discovery_tokens_cairn_uri
  ON discovery_tokens (cairn_uri);

CREATE TABLE IF NOT EXISTS discovery_visits (
  visit_uri TEXT PRIMARY KEY,
  cairn_uri TEXT NOT NULL,
  indexed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discovery_visits_cairn_uri
  ON discovery_visits (cairn_uri);

CREATE TABLE IF NOT EXISTS view_dedup (
  hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_view_dedup_expires_at
  ON view_dedup (expires_at);

CREATE TABLE IF NOT EXISTS view_counts (
  cairn_uri TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS blocked_items (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  target TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL,
  reported_by TEXT,
  blocked_at TEXT NOT NULL,
  blocked_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_blocked_items_type_target
  ON blocked_items (type, target);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  reporter_did TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_reports_status_created
  ON reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_target
  ON reports (target);
