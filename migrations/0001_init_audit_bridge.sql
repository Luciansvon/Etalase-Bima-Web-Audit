-- AI Audit Bridge initial D1 SQLite schema (v2 hardened)

CREATE TABLE IF NOT EXISTS audit_batches (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL,
  audit_round INTEGER NOT NULL,
  provider TEXT NOT NULL,
  model_note TEXT,
  audited_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  finding_count INTEGER NOT NULL,
  duplicate_count INTEGER NOT NULL,
  ip_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_findings (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL,
  project TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  local_id TEXT,
  title TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('P0', 'P1', 'P2', 'P3')),
  category TEXT NOT NULL,
  location TEXT NOT NULL,
  repro_steps_json TEXT NOT NULL,
  expected TEXT NOT NULL,
  actual TEXT NOT NULL,
  evidence TEXT NOT NULL,
  confidence TEXT NOT NULL,
  suggested_fix TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'verified', 'false_positive', 'fixed')),
  first_round INTEGER NOT NULL,
  last_round INTEGER NOT NULL,
  seen_count INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(project, fingerprint)
);

CREATE INDEX IF NOT EXISTS idx_findings_project_status
  ON audit_findings(project, status);

CREATE INDEX IF NOT EXISTS idx_findings_severity
  ON audit_findings(severity);

CREATE TABLE IF NOT EXISTS auth_attempts (
  ip_hash TEXT NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('submit', 'admin')),
  fail_count INTEGER NOT NULL,
  window_start INTEGER NOT NULL,
  PRIMARY KEY (ip_hash, scope)
);
