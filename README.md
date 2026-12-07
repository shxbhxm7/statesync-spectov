# StateSync

### Websites That Resume Themselves

**Cross-device state continuity · SpectoV National Hackathon 2026 · Web Development**

![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=nodedotjs&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white) ![Redis](https://img.shields.io/badge/Redis-Realtime-DC382D?logo=redis&logoColor=white) ![Docker](https://img.shields.io/badge/Docker-Deployment-2496ED?logo=docker&logoColor=white)

**StateSync is a local-first operational state continuity system that captures, synchronizes and reconstructs a user's working context across devices, browser restarts and network interruptions.** A dashboard editor serves as the reference application for demonstrating the recovery engine.

[**Launch Live Demo**](https://statesync-spectov.onrender.com) · [Source Code](https://github.com/shxbhxm7/statesync-spectov)

> No account or password is required to launch an isolated public demo. Free-tier hosting may take a moment to wake up. Use synthetic data only.

## Quick navigation

[Live demo](#try-the-live-demo) · [Core capabilities](#core-capabilities) · [Architecture](#system-architecture) · [Technology stack](#technology-stack) · [Security](#workspace-security-and-demo-limits) · [Setup](#run-locally) · [Verification](#testing-and-verification)

## The problem

Traditional autosave preserves a document, but not necessarily the context in which it was being edited. A browser crash, interrupted connection or device switch can lose unsaved changes, workflow progress, selected components, scroll position and temporary inputs.

StateSync treats that working context as a versioned, recoverable application snapshot, independent of explicit document saves.

| Conventional document autosave | StateSync |
| --- | --- |
| Saves document content | Captures document and operational context |
| May depend on connectivity | Persists snapshots locally before synchronization |
| Reopens a saved document | Reconstructs a captured working session |
| May overwrite competing edits | Detects revision conflicts and supports manual recovery |

## What makes StateSync different

**A document save is not a working-state capture.** StateSync maintains the last durable working snapshot separately from the explicitly saved dashboard version. This lets a user recover unfinished work without treating every intermediate edit as a committed document update.

For example, an analyst can leave a dashboard halfway through configuration, recover its selected widget, workflow stage and temporary calculation after a refresh, and explicitly resume the synchronized snapshot on another paired device.

## Core capabilities

- **Automatic state capture:** unsaved edits, widgets, selected component, workflow stage, editor route, scroll position, calculator inputs and unapplied widget drafts.
- **Local-first persistence:** durable IndexedDB snapshots and revision counters, with multiple dashboard sessions per device.
- **Offline recovery:** cached application shell, offline editing and persistent synchronization queue with automatic retries after reconnection.
- **Cross-device continuity:** discover synchronized sessions and explicitly restore a selected working state on another paired device.
- **Conflict handling:** atomic snapshot revision ordering, optimistic document version checks and manual version selection that preserves competing work.
- **Snapshot history:** inspect and recover historical working states through the Timeline.
- **Realtime discovery:** Redis-backed presence and Pub/Sub with WebSocket notifications and REST refresh.
- **Isolated public demos:** workspace-scoped API access, database ownership, browser storage and realtime communication.
- **Workspace switching:** one-click demo entry, single-use device pairing codes, private password login and sidebar or Settings logout without manually clearing browser storage.
- **State visibility:** an inspector exposes local revision, synchronization status and captured working context; the Sync Center reports pending work and recovery status.

## System architecture

```mermaid
flowchart LR
    UI[React editor] --> CAP[State engine and capture hooks]
    CAP --> IDB[(IndexedDB / Dexie)]
    IDB --> SYNC[Revision-aware sync engine]
    SYNC --> AUTH[Workspace access layer]
    AUTH --> API[Express REST API]
    API --> PG[(PostgreSQL)]
    API --> REDIS[(Redis Pub/Sub)]
    REDIS --> WS[WebSocket notifications]
    WS --> REMOTE[Remote session discovery]
    REMOTE --> API
    IDB --> RESTORE[State reconstruction]
    RESTORE --> UI
    SW[Service Worker / Cache Storage] --> UI
```

### Capture, synchronize, reconstruct

```mermaid
sequenceDiagram
    participant A as Device A
    participant L as Local IndexedDB
    participant S as StateSync API
    participant P as PostgreSQL
    participant B as Device B
    A->>L: Persist snapshot and allocate revision
    Note over A,L: Local capture works offline
    L->>S: Upload pending snapshot when online
    S->>P: Validate workspace and revision
    P-->>S: Accept, acknowledge retry or reject conflict
    S-->>L: Synchronization result
    B->>S: Discover sessions in paired workspace
    S-->>B: Return selected snapshot
    B->>B: Reconstruct working context
```

Snapshots carry a schema version, snapshot identity, device and dashboard identity, capture time, navigation, workflow, document state, UI state and temporary working data. The synchronization queue associates each snapshot with a monotonic revision and retry metadata.

The server rejects stale revisions, recognizes identical retries and separates working snapshots from explicitly saved dashboard versions. WebSocket notifications trigger session discovery updates rather than replacing durable REST synchronization.

## Try the live demo

1. Open the [live application](https://statesync-spectov.onrender.com) and select **Launch Live Demo**.
2. Create a dashboard, add widgets, change the workflow stage and enter temporary calculator values or a widget draft.
3. Refresh the page and resume the captured working session.
4. Wait until synchronization completes. In **Settings**, generate a pairing code.
5. Open the live URL on another device or a separate browser profile. Join using the code, then use **Devices** to select and restore the synchronized session.
6. After the application has loaded online, disconnect the network, edit the dashboard and refresh. Reconnect and observe pending snapshots synchronize.
7. Explore **Timeline** and **Sync Center** to inspect recovery history and synchronization status.

To start another isolated demo or return to private login, use **Logout** at the bottom of the sidebar or **Settings → Switch Workspace / Logout**. Both actions share the same confirmation and local-persistence safeguards. Logout requires connectivity; synchronize pending work before leaving. Keep another paired device or an unused, valid pairing code if you need to rejoin the same demo workspace.

Returning visitors with a valid workspace session may open directly into their workspace. Use a fresh browser profile or incognito window to see the public entry page.

## Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, React Router, CSS |
| State management | Reducer-based StateEngine, React hooks |
| Local persistence | IndexedDB, Dexie.js |
| Offline shell | Service Worker, Cache Storage |
| Backend | Node.js, Express.js, REST APIs |
| Database | PostgreSQL, JSONB, SQL migrations |
| Realtime | WebSockets, Redis Pub/Sub and presence |
| Validation | Shared Zod schemas |
| Testing | Vitest, Node test runner, Supertest, PGlite, fake-indexeddb |
| Infrastructure | Docker, Docker Compose, Nginx, GitHub Actions |
| Cloud hosting | Render, Neon PostgreSQL, Render Key Value |

## Workspace security and demo limits

The cloud deployment supports a password-protected private workspace and temporary isolated public demo workspaces. Workspace identity is resolved by the server, not trusted from client-supplied identifiers. Signed HTTPS-only HttpOnly cookies, origin checks, scoped database queries and realtime channels protect workspace boundaries. Browser storage is also scoped by workspace.

| Public demo resource | Limit |
| --- | --- |
| Workspace lifetime | 48 hours |
| Dashboards | 5 per workspace |
| Widgets | 20 per dashboard |
| Devices with saved state | 5 per workspace |
| Snapshot history | Latest 100 entries per dashboard |
| Pairing code | Single-use, up to 15 minutes |

Authentication endpoints have per-process rate limits. Logout clears authentication cookies while retaining local drafts. This is a demonstration access model, not a full production identity or enterprise authorization system.

## Run locally

### Option A — Docker (recommended)

Requires Docker Desktop with Compose.

```bash
git clone https://github.com/shxbhxm7/statesync-spectov.git
cd statesync-spectov
docker compose up --build -d
docker compose ps
```

Open **http://localhost:8085**. Local Compose runs the reference application with a separate PostgreSQL volume and Redis instance; it does not enable the cloud workspace welcome flow by default.

```bash
docker compose logs -f server
docker compose down
```

Stopping Compose retains the database. Do not use `docker compose down -v` unless you intend to delete local database data.

### Option B — Development setup

Requires Node.js 24, npm, PostgreSQL and optionally Redis.

```bash
npm ci --prefix shared
npm ci --prefix server
npm ci --prefix client
```

Create a dedicated PostgreSQL database and initialize a fresh local database using `server/schema.sql`. Copy `server/.env.example` to `server/.env` and configure your local connection string:

```dotenv
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/statesync
REDIS_URL=redis://127.0.0.1:6379
```

Omit `REDIS_URL` if using the single-instance realtime fallback. Start the server and client in separate terminals:

```bash
npm --prefix server run dev
npm --prefix client run dev
```

For offline testing, use a production frontend build:

```bash
npm --prefix client run build
npm --prefix client run preview
```

Open http://localhost:4173 with the backend running. Browser storage is origin-specific.

## Cloud deployment

The single-origin cloud image serves the built React application and Express API behind an HTTPS hosting proxy. The cloud initializer manages schema setup and versioned migrations. Back up existing databases before migration; do not manually initialize a fresh cloud database ahead of the initializer.

```bash
docker build -f Dockerfile.cloud -t statesync-cloud .
```

Configure the Render service with `Dockerfile.cloud`, health check `/api/health` and the following environment variables:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string (optional single-instance fallback) |
| `DEMO_PASSWORD` | Private workspace password |
| `WORKSPACE_SESSION_SECRET` | Random signing secret, at least 32 characters |
| `STATESYNC_CLOUD` | `true` (set by cloud image) |
| `STATESYNC_WORKSPACE_STAGING` | `true` to enable isolated workspace runtime |
| `STATESYNC_PUBLIC_DEMO` | `true` to enable public demo entry |
| `DEMO_ORIGIN` | Exact HTTPS service origin, or use Render-provided origin |

Keep credentials and signing secrets out of version control. The public demo does not require sharing the private password.

## Repository structure

```text
statesync-spectov/
├── client/              React UI, state capture, local storage and sync engine
├── server/              Express API, repositories, realtime and deployment access
│   ├── migrations/      Versioned database migrations
│   └── schema.sql       Base database schema
├── shared/              Shared snapshot validation and revision contracts
├── .github/workflows/   Continuous integration
├── compose.yaml         Local multi-container environment
├── Dockerfile.client    Frontend container
├── Dockerfile.server    Backend container
└── Dockerfile.cloud     Single-origin cloud deployment
```

## Testing and verification

```bash
npm --prefix server run test -- --pool=threads --maxWorkers=1 --testTimeout=60000
npm --prefix client run test -- --pool=threads --maxWorkers=1
node --test server/deployment/access.test.node.js server/deployment/runtimeAccess.test.node.js server/deployment/workspaceAccess.test.node.js
npm --prefix client run lint
npm --prefix client run build
docker compose config
```

The worker-thread option avoids an observed Windows fork-worker crash. An earlier release checkpoint recorded 490 passing frontend tests and 78 passing backend tests (568 total), a successful production build and no lint errors. The final sidebar logout patch adds six frontend regression tests. The latest full-suite count and production Lighthouse scores should be confirmed by a fresh release run; the earlier counts are not presented as results of that run. Automated coverage includes dashboard CRUD, version conflicts, snapshot validation, revision ordering, retry handling and workspace isolation. GitHub Actions runs repository checks; browser and deployment smoke tests are separate.

Reported manual release verification covered anonymous entry, private login, workspace isolation, cross-device pairing, offline recovery and logout. The final local Docker verification also covered the updated editor controls and sidebar logout.

### Performance and reliability

- Local-first IndexedDB persistence avoids requiring a network round trip for every state capture.
- A revision-aware retry queue and multi-tab coordination protect synchronization ordering.
- Route-level loading and a cached application shell reduce unnecessary initial loading and support offline re-entry.
- Stable editor controls and inspector fields reduce layout changes during automatic capture.

These are implementation characteristics, not throughput or latency guarantees.

## Development roadmap

The core release is implemented and deployed. The following milestones reflect the completed implementation, rather than the original development plan.

| Phase | Milestone | Status |
| --- | --- | --- |
| 1–14 | Full-stack foundation and core dashboard editor | Completed |
| 15–16 | Automatic capture, IndexedDB persistence and local recovery | Completed |
| 17A–C | HTTP reliability, server revision protection and durable local queue | Completed |
| 17D–K | Retry policy, centralized SyncEngine and multi-tab coordination | Completed |
| 18 | Cross-device session recovery | Completed |
| 19–20 | Redis presence, Pub/Sub, WebSocket notifications and reconnection | Completed |
| 21–22 | Manual conflict resolution and historical checkpoints | Completed |
| 23–24 | Temporary working context, offline shell and crash recovery | Completed |
| 25–26 | Automated testing, Docker, CI/CD and cloud deployment | Completed |
| Release | Workspace isolation, signed sessions, pairing, public demo quotas and logout | Completed |
| Final polish | Responsive ivory design, public entry, stable editor controls and shared sidebar logout | Completed |

**Release status:** Deployed and operational, based on reported live functional verification.

## Current limitations

- Offline changes cannot reach another device until they have synchronized; crash recovery is limited to the latest durable capture.
- Offline loading requires a successful prior online load and cached application shell. Browser storage may be evicted.
- Remote recovery and conflict selection are explicit; arbitrary competing edits are not automatically merged.
- Presence is scoped to the Devices page. The reference editor demonstrates temporary state rather than arbitrary pending network operations or complete navigation history.
- Public demo access expires. Local drafts may remain after logout but cannot restore access to an expired or inaccessible workspace.
- The dashboard is a reference application, not a full analytics platform. The project is not intended for sensitive production data.

## Future enhancements

These are extensions beyond the current release, not unfinished core continuity features.

- Individual user accounts and role-based access control.
- Automatic field-level conflict merging and incremental snapshot synchronization.
- Advanced dataset imports, visualizations and dashboard publishing.
- Configurable retention, workspace administration and production observability.
- A reusable state-continuity SDK for third-party applications.

## Project author

**Shubham Sharma** · [GitHub](https://github.com/shxbhxm7)

SpectoV National Hackathon 2026 — Web Development track

StateSync — an engineering demonstration of making working context recoverable, portable and resilient to interruption.
