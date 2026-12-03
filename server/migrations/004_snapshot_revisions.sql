BEGIN;

ALTER TABLE state_snapshots
ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 0;

ALTER TABLE state_snapshots
ADD CONSTRAINT state_snapshots_revision_nonnegative
CHECK (revision >= 0);

COMMIT;