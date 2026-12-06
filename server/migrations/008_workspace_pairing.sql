CREATE TABLE workspace_pairing_codes (
 code_hash text PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX workspace_pairing_expiry_idx ON workspace_pairing_codes(expires_at);
