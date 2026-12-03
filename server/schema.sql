CREATE TABLE dashboards (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    widgets JSONB NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE state_snapshots (
    id SERIAL PRIMARY KEY,
    device_id TEXT NOT NULL,
    dashboard_id INTEGER REFERENCES dashboards(id),
    state JSONB NOT NULL,
    revision INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT state_snapshots_device_dashboard_key
        UNIQUE (device_id, dashboard_id),

    CONSTRAINT state_snapshots_revision_nonnegative
        CHECK (revision >= 0)
);

CREATE INDEX IF NOT EXISTS idx_snapshots_updated_at
ON state_snapshots (updated_at DESC);