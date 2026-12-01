# StateSync

StateSync is a full-stack web application where a user's complete operational state can be captured, synchronized, and reconstructed across devices.

## Objective

To provide a reliable state management system that maintains
application continuity and improves the user experience.

## Technology Stack

| Layer           | Technology                |
| --------------- | ------------------------- |
| Frontend        | React, Vite               |
| Backend         | Node.js, Express.js       |
| Database        | PostgreSQL                |
| Testing         | Vitest, Supertest, PGlite |
| Version Control | Git, GitHub               |

## Backend Features

- RESTful API architecture
- PostgreSQL connection pooling
- Dashboard creation, retrieval and updates
- JSON-based widget storage
- Application state persistence
- Session state restoration
- Device-based state snapshots
- Optimistic concurrency control
- Request validation and error handling
- Automated API integration tests

## Backend Architecture

```text
Client Application
        |
     REST API
        |
   Express Server
        |
  Connection Pool
        |
    PostgreSQL
```

## Database Design

### Dashboards

Stores dashboard configurations, widgets and version information.

| Column     | Type        |
| ---------- | ----------- |
| id         | SERIAL      |
| title      | TEXT        |
| widgets    | JSONB       |
| version    | INTEGER     |
| updated_at | TIMESTAMPTZ |

### State Snapshots

Stores the latest application state associated with each device.

| Column       | Type        |
| ------------ | ----------- |
| id           | SERIAL      |
| device_id    | TEXT        |
| dashboard_id | INTEGER     |
| state        | JSONB       |
| updated_at   | TIMESTAMPTZ |

## API Endpoints

| Method | Endpoint            | Description                 |
| ------ | ------------------- | --------------------------- |
| GET    | /api/health         | Server health check         |
| GET    | /api/db-health      | Database connectivity check |
| GET    | /api/dashboards     | Retrieve all dashboards     |
| GET    | /api/dashboards/:id | Retrieve a dashboard        |
| POST   | /api/dashboards     | Create a dashboard          |
| PUT    | /api/dashboards/:id | Update a dashboard          |
| PUT    | /api/state          | Save application state      |
| GET    | /api/state/latest   | Retrieve latest state       |

## Concurrency Control

StateSync uses optimistic concurrency control to prevent
outdated dashboard updates from overwriting newer changes.

Each dashboard maintains a version number. Updates are accepted
only when the supplied base version matches the current database
version. Conflicting updates return HTTP 409 Conflict.

## Backend Setup

### Prerequisites

- Node.js
- npm
- PostgreSQL

### Installation

```bash
cd server
npm install
```

Create a PostgreSQL database named `statesync_spectov`
and execute `server/schema.sql` against it.

Create a `.env` file inside the server directory.

```env
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/statesync_spectov
```

Start the development server:

```bash
npm run dev
```

The backend runs at:

http://localhost:5000

## Testing

Run the backend integration tests:

```bash
cd server
npm test
```

Tests use an isolated in-memory PostgreSQL database through
PGlite, without affecting the development database.

## Project Structure

```text
statesync-spectov/
├── server/
│   ├── app.js
│   ├── app.test.js
│   ├── db.js
│   ├── schema.sql
│   ├── server.js
│   ├── package.json
│   └── .env.example
├── .gitignore
└── README.md
```

## Current Limitations

- Authentication and authorization are not yet implemented.
- State retrieval is not yet isolated by user.
- The application is intended for local development.

## Development Status

- [x] Backend initialization
- [x] PostgreSQL integration
- [x] Database schema
- [x] Dashboard REST API
- [x] State persistence API
- [x] Backend automated test suite
- [ ] Frontend implementation
- [ ] Dashboard editor
- [ ] Client-side state management
- [ ] Offline recovery
- [ ] Frontend testing
