# StateSync Spectov

**Websites that resume themselves — a local-first application state recovery system.**

StateSync Spectov is a full-stack engineering project exploring how web applications can preserve and reconstruct operational state across interruptions, browser sessions and devices. A dashboard editor serves as the reference application for demonstrating state capture, persistence, synchronization and recovery.

> **Development status:** Active development — Step 17C, persistent synchronization queue. Local recovery and server persistence are implemented; automatic cross-device recovery and real-time synchronization are planned.

## Problem statement

Traditional web applications often restore saved documents but lose the context in which users were working: unsaved edits, selected components, scroll position and workflow progress. StateSync aims to preserve that context so users can continue where they left off, even after network interruptions or browser restarts.

## Implemented capabilities

| Area                | Capabilities                                                                                                                              |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard editor    | Create and edit dashboards, manage widgets, track unsaved changes and navigate a four-stage workflow (Data, Widgets, Configure, Publish). |
| Automatic capture   | Capture document state, selected widget, scroll position, workflow stage, editor route and device identity.                               |
| Local persistence   | Store snapshots in IndexedDB, maintain multiple dashboard sessions per device and restore locally saved working state.                    |
| Session discovery   | Resume the latest local session from the homepage; retrieve server-side sessions and known devices.                                       |
| Network handling    | Local capture while disconnected, basic reconnect synchronization, connection and capture status indicators.                              |
| Backend persistence | Express REST APIs, PostgreSQL connection pooling, JSONB snapshot storage and shared schema validation.                                    |
| Concurrency         | Optimistic dashboard version control, atomic snapshot revision ordering and duplicate retry detection on the server.                      |
| HTTP reliability    | Structured client errors, request timeouts, cancellation and Retry-After parsing.                                                         |

The durable revision-aware client queue is under development. The existing client uses legacy revision-zero writes until the new queue is integrated.

## Technology stack

| Layer               | Technology                                |
| ------------------- | ----------------------------------------- |
| Frontend            | React, Vite, React Router                 |
| State management    | Reducer-based state engine, React hooks   |
| Browser persistence | IndexedDB, Dexie.js                       |
| Backend             | Node.js, Express.js                       |
| Database            | PostgreSQL, JSONB                         |
| Shared validation   | Zod                                       |
| Testing             | Vitest, Supertest, PGlite, fake-indexeddb |
| Version control     | Git, GitHub                               |

Redis, WebSockets, service workers, Playwright and Docker are planned, not current runtime requirements.

## Architecture

```mermaid
flowchart TD
    UI[React dashboard editor] --> SE[State engine and capture hooks]
    SE --> V[Shared snapshot validation]
    V --> IDB[(IndexedDB / Dexie)]
    IDB --> C[Capture controller / snapshot service]
    C --> HTTP[HTTP client]
    HTTP --> API[Express REST API]
    API --> R[Snapshot repository]
    R --> PG[(PostgreSQL)]
    IDB --> Restore[Local session restoration]
    Restore --> UI
    IDB -. planned .-> Sync[Persistent SyncEngine]
    Sync -. planned .-> HTTP
```

The current capture controller schedules uploads in memory. The planned application-level SyncEngine will discover durable pending records, coordinate uploads across tabs and retry eligible failures without requiring each dashboard to be reopened.

## State capture model

A versioned snapshot contains a unique snapshot ID, device ID, dashboard ID and captured state:

```text
snapshot
├── schemaVersion
├── snapshotId
├── deviceId
├── dashboardId
└── state
    ├── deviceName / capturedAt
    ├── navigation: route
    ├── workflow: step
    ├── document: title, widgets, baseVersion, unsavedChanges
    ├── ui: selectedWidgetId, scrollPosition
    └── temporary: calculations, unfinishedActions
```

The temporary-state fields are reserved for future functionality; their presence in the schema does not imply that advanced calculations or unfinished actions are already restored.

### Consistency and reliability

- **Dashboard versions:** saved dashboard updates require a matching base version; stale updates return HTTP 409.
- **Snapshot revisions:** a separate server-side revision orders snapshots for each device-dashboard pair. Newer revisions are accepted; stale or conflicting revisions are rejected. An identical retry of the current positive revision returns the existing snapshot without rewriting it.
- **Legacy compatibility:** revision zero is reserved for existing clients; legacy writes do not have positive-revision ordering guarantees and cannot overwrite a positive revision.
- **Local acknowledgements:** snapshot identity checks prevent an older upload acknowledgement from marking a newer local snapshot as synchronized.
- **Planned queue design:** allocate revisions atomically in IndexedDB, coalesce full-state snapshots per session, persist retry metadata and retain conflicts for manual resolution.

## Database design

### PostgreSQL

| Table             | Core fields                                                          |
| ----------------- | -------------------------------------------------------------------- |
| `dashboards`      | `id`, `title`, `widgets`, `version`, `updated_at`                    |
| `state_snapshots` | `id`, `device_id`, `dashboard_id`, `state`, `revision`, `updated_at` |

Snapshots have a unique constraint on `(device_id, dashboard_id)`, a nonnegative revision constraint and an index on `updated_at`. The snapshot table stores the latest state per session, not historical versions. Dataset and publishing extensions are deferred from the core workflow.

### IndexedDB

`StateSyncDB` stores snapshots keyed by `[deviceId+dashboardId]`. Version 2 is being introduced to add a `revisionCounters` store and retry scheduling metadata while preserving existing local records. The migration and atomic client writes must be verified before the queue is considered complete.

## REST API

| Method | Endpoint              | Description                                       |
| ------ | --------------------- | ------------------------------------------------- |
| GET    | `/api/health`         | Server health                                     |
| GET    | `/api/db-health`      | Database connectivity                             |
| GET    | `/api/dashboards`     | List dashboards                                   |
| GET    | `/api/dashboards/:id` | Retrieve a dashboard                              |
| POST   | `/api/dashboards`     | Create a dashboard                                |
| PUT    | `/api/dashboards/:id` | Update a dashboard with version checking          |
| PUT    | `/api/state`          | Persist a working snapshot with optional revision |
| GET    | `/api/state/latest`   | Retrieve the latest server snapshot               |
| GET    | `/api/state/sessions` | List dashboard sessions                           |
| GET    | `/api/devices`        | List known devices                                |

These endpoints currently operate in a single-demo-account environment and are not protected by user authentication.

## Getting started

### Prerequisites

- Node.js compatible with the installed Vite and Vitest versions (a current supported LTS release is recommended)
- npm
- PostgreSQL
- Git

### 1. Clone the repository

```bash
git clone https://github.com/shxbhxm7/statesync-spectov.git
cd statesync-spectov
```

### 2. Configure PostgreSQL

Create a database named `statesync_spectov`. For a fresh database, execute `server/schema.sql` using pgAdmin or psql. For an existing database, apply only the outstanding migrations in `server/migrations/` in order; do not rerun the fresh schema or reapply an already completed migration.

Create `server/.env` using `server/.env.example` as a reference:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/statesync_spectov
```

Replace the placeholder with your own database credentials. Never commit `.env` or real credentials.

### 3. Start the backend

```bash
cd server
npm install
npm run dev
```

Backend: http://localhost:5000

### 4. Start the frontend

From the repository root, open a separate terminal:

```bash
cd client
npm install
npm run dev
```

Frontend: http://localhost:5173

Vite proxies `/api` requests to the backend on port 5000.

## Demonstration

1. Create a dashboard and open its editor.
2. Edit its title, add widgets and change the workflow stage.
3. Select a widget, scroll and leave some edits unsaved in the dashboard document.
4. Allow the capture status to confirm local persistence or synchronization.
5. Return home and resume the session. Verify the restored edits, selection, stage and scroll position.
6. With the editor already loaded, disconnect the network and make changes. Verify local persistence, then reconnect and check synchronization.

Full offline page loading and automatic replay of all pending sessions after browser restart are not yet guaranteed.

## Testing and quality checks

Backend (from repository root):

```bash
cd server
npm test
```

Frontend (from repository root):

```bash
cd client
npm run lint
npm test
npm run build
```

Backend integration tests use an isolated PGlite database rather than the development PostgreSQL instance. Frontend tests cover state transitions, snapshot validation, capture scheduling and IndexedDB persistence using fake-indexeddb.

The last confirmed backend regression run passed **54 tests**. An additional 20 revision-protection tests have been supplied for stale writes, duplicate retries, validation, session isolation and overlapping submissions; their final run is pending confirmation. PGlite tests do not replace multi-connection PostgreSQL concurrency tests.

## Project structure

```text
statesync-spectov/
├── client/
│   └── src/
│       ├── components/       # Reusable UI
│       ├── hooks/            # Capture and scroll tracking
│       ├── pages/            # Homepage and editor
│       ├── services/         # Session and snapshot services
│       ├── state/            # StateEngine, snapshot model, device identity
│       ├── storage/          # Dexie and local snapshot persistence
│       ├── utils/            # Shared client utilities
│       └── api.js            # REST client interface
├── server/
│   ├── migrations/           # Database upgrades
│   ├── repositories/         # Snapshot persistence
│   ├── validation/           # Request validation
│   ├── app.js                # Express application
│   ├── app.test.js           # API integration tests
│   ├── db.js                 # PostgreSQL connection pool
│   ├── schema.sql            # Fresh database schema
│   ├── server.js             # Server entry point
│   └── .env.example
├── shared/                   # Shared snapshot schema and revision rules
└── README.md
```

## Development roadmap

| Step  | Milestone                                                                    | Status                                      |
| ----- | ---------------------------------------------------------------------------- | ------------------------------------------- |
| 1–14  | Full-stack foundation and core dashboard editor                              | Implemented                                 |
| 15    | Automatic state capture                                                      | Implemented                                 |
| 16    | IndexedDB and local session recovery                                         | Implemented                                 |
| 17A   | HTTP reliability                                                             | Implemented                                 |
| 17B   | Server snapshot revision protection                                          | Implemented; final new test run unconfirmed |
| 17C   | Durable queue and atomic local revisions                                     | In progress                                 |
| 17D–K | Retry policy, centralized SyncEngine, multi-tab coordination and integration | Planned                                     |
| 18    | Cross-device session recovery                                                | Planned                                     |
| 19    | Redis presence, heartbeat TTL and Pub/Sub                                    | Planned                                     |
| 20    | WebSocket notifications and reconnection                                     | Planned                                     |
| 21    | Manual conflict resolution preserving both versions                          | Planned                                     |
| 22    | Session timeline and historical checkpoints                                  | Planned                                     |
| 23    | Advanced navigation, calculations and unfinished-action recovery             | Planned                                     |
| 24    | Service worker, offline app shell and crash resilience                       | Planned                                     |
| 25    | End-to-end and concurrency testing                                           | Planned                                     |
| 26    | Docker, CI/CD, deployment and documentation                                  | Planned                                     |

Authentication, authorization, user isolation, advanced datasets and visualizations, full publishing and dashboard deletion are deferred enhancements.

## Current limitations

- This is a local-development prototype, not a production-ready multi-user service. Do not expose it publicly without access controls and security hardening.
- Offline edits cannot appear on another device until uploaded successfully.
- Recovery is limited to the latest successfully persisted state; storage failures, browser data deletion or eviction can cause loss of local data.
- The current synchronization scheduler is not durable across browser termination; the persistent queue is under development.
- Server revision protection is scoped to a device-dashboard pair and does not resolve cross-device editing conflicts.
- Historical snapshots, full offline app loading and real-time device presence are not yet implemented.

## Repository

[github.com/shxbhxm7/statesync-spectov](https://github.com/shxbhxm7/statesync-spectov)
