# StateSync Spectov

**Websites that resume themselves.** A local-first operational state recovery reference application built around a dashboard editor.

## Problem and approach
Saved documents alone do not preserve working context. StateSync captures unsaved edits, workflow stage, selected widget, scroll position, calculator inputs and unapplied widget drafts. It stores snapshots locally and synchronizes them to a server when connectivity permits.

## Architecture
```mermaid
flowchart LR
  UI[React editor] --> IDB[(IndexedDB / Dexie)]
  IDB --> Q[Revision-aware sync engine]
  Q --> API[Express REST API]
  API --> PG[(PostgreSQL snapshots and history)]
  API --> R[Redis Pub/Sub]
  R --> WS[WebSocket notifications]
  WS --> UI2[Remote session discovery]
  SW[Service Worker / Cache Storage] --> UI
```

- React, Vite, React Router; reducer-based editor state and Zod shared validation.
- IndexedDB durable queue, retry deadlines, exponential backoff and cross-tab coordination.
- PostgreSQL atomic revision ordering, optimistic document version checks and historical snapshots.
- Redis presence and Pub/Sub; WebSocket notifications with reconnect and REST refresh.
- Explicit remote recovery and manual version selection; preserve local versions before replacement.
- Production Service Worker precaches application assets, including lazy-loaded routes. APIs are not cached.

## Run locally with Docker
Requires Docker Desktop / Compose. From the repository root:
```sh
docker compose up --build -d
docker compose ps
docker compose logs -f server
```
Open http://localhost:8080. This creates a separate PostgreSQL volume and initializes the current schema on first startup. It does not import your existing pgAdmin database or browser sessions. Stop with `docker compose down` (retain data). Do not use `down -v` unless you intend to delete the database. Local demo credentials are not production secrets.

## Development
Requires Node 24, PostgreSQL and optionally Redis. Install dependencies in shared, server and client with `npm ci` in each directory. Create a fresh database using `server/schema.sql`; existing older databases need the applicable numbered migrations instead. Configure `server/.env` using `server/.env.example` and optionally `REDIS_URL=redis://127.0.0.1:6379`.

Run `npm run dev` in server and client separately. For offline testing run `npm run build` and `npm run preview` in client; open http://localhost:4173. Browser storage is origin-specific.

## Demonstration
1. Create a dashboard, edit widgets, select a workflow stage and enter temporary calculator values and a widget draft.
2. Wait for synchronization. Open the same dashboard URL in a fresh browser profile on the same origin and select a remote session, or use Devices.
3. Disconnect the network after the production Service Worker is active. Reload, resume the local session and edit offline. Reconnect and observe synchronization.
4. Use Timeline to review and restore a historical snapshot; verify that the replaced local version remains recoverable.
5. Open Devices in a second browser and observe live session notifications.

## Verification
```sh
npm test --prefix server
npm test --prefix client
npm run lint --prefix client
npm run build --prefix client
```
GitHub Actions runs these checks and validates Compose configuration. Browser and container smoke tests are manual; CI is not a deployment pipeline.

## Scope and limitations
Single-demo-account system: no authentication, authorization or tenant isolation. Do not expose to the public internet or use sensitive data. Presence is scoped to the Devices page. Offline changes cannot reach other devices until synchronized; crash recovery is limited to durable captures. Existing local sessions take priority over remote discovery. Recovery is manual rather than automatic merging, and explicit document-save conflicts are separate. History has no retention policy. The calculator and widget draft demonstrate temporary state, not arbitrary pending network operations or full navigation history. Initial offline use requires a completed online installation. Browser storage can be evicted. The dashboard is a reference editor, not a full analytics platform.
