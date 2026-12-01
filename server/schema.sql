CREATE TABLE dashboards (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    widgets JSONB NOT NULL DEFAULT '[]',
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE state_snapshots (
    id SERIAL PRIMARY KEY,
    device_id TEXT NOT NULL UNIQUE,
    dashboard_id INTEGER REFERENCES dashboards(id),
    state JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);