-- Installed portals
CREATE TABLE IF NOT EXISTS installs (
  portal_id        BIGINT PRIMARY KEY,
  access_token     TEXT NOT NULL,
  refresh_token    TEXT NOT NULL,
  expires_at       TIMESTAMPTZ NOT NULL,
  hub_domain       TEXT,
  installed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  uninstalled_at   TIMESTAMPTZ
);

-- Pending property provisioning requests
CREATE TABLE IF NOT EXISTS pending_property_requests (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_id        BIGINT NOT NULL REFERENCES installs(portal_id),
  callback_id      TEXT NOT NULL UNIQUE,
  object_type      TEXT NOT NULL,
  property_name    TEXT NOT NULL,
  property_label   TEXT NOT NULL,
  property_type    TEXT NOT NULL,
  field_type       TEXT NOT NULL,
  group_name       TEXT NOT NULL,
  requested_by     TEXT,
  status           TEXT NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  requested_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at      TIMESTAMPTZ,
  resolved_by      TEXT
);

-- Immutable audit log
CREATE TABLE IF NOT EXISTS property_audit_log (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_id        BIGINT NOT NULL,
  object_type      TEXT NOT NULL,
  property_name    TEXT NOT NULL,
  action           TEXT NOT NULL,  -- created | rejected | auto_approved
  actor            TEXT,           -- admin email or 'auto'
  request_id       UUID REFERENCES pending_property_requests(id),
  occurred_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata         JSONB
);

-- Per-portal, per-property auto-approve rules
CREATE TABLE IF NOT EXISTS auto_approve_rules (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portal_id        BIGINT NOT NULL REFERENCES installs(portal_id),
  object_type      TEXT NOT NULL,
  property_name    TEXT NOT NULL,
  enabled          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(portal_id, object_type, property_name)
);

CREATE INDEX IF NOT EXISTS idx_pending_requests_portal ON pending_property_requests(portal_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_log_portal ON property_audit_log(portal_id, occurred_at DESC);
