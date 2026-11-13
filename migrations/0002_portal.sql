-- Client portal (docs/CLIENT_PORTAL_PLAN.md). Off on the live site until the owners switch it on (PORTAL_ENABLED).
-- Sign-in links and sessions are stored only as SHA-256 hashes. Deleting a client deletes its items, links and sessions.
CREATE TABLE portal_clients (
  id TEXT PRIMARY KEY,                 -- uuid
  email TEXT UNIQUE NOT NULL,          -- lower case
  name TEXT NOT NULL,
  organisation TEXT NOT NULL,
  client_type TEXT NOT NULL,           -- founder | corporation | investor | partner
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL             -- staff identity from the admin gate
);
CREATE TABLE portal_tokens (
  token_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,            -- 15 minutes after issue
  used_at TEXT
);
CREATE TABLE portal_sessions (
  session_hash TEXT PRIMARY KEY,
  client_id TEXT NOT NULL,
  expires_at TEXT NOT NULL             -- 12 hours after sign-in
);
CREATE TABLE portal_items (
  id TEXT PRIMARY KEY,                 -- uuid
  client_id TEXT NOT NULL,
  kind TEXT NOT NULL,                  -- engagement | invoice | document | deadline
  title TEXT NOT NULL,
  status TEXT,
  note TEXT,
  due_date TEXT,                       -- YYYY-MM-DD (deadlines)
  file_key TEXT,                       -- R2 key under portal/<client id>/ (documents)
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_portal_items_client ON portal_items(client_id);
CREATE TABLE portal_audit (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,                 -- staff identity, or "client"
  action TEXT NOT NULL,                -- client_created | client_removed | item_added | item_removed | signed_in
  client_id TEXT
);
CREATE INDEX idx_portal_audit_at ON portal_audit(at);
