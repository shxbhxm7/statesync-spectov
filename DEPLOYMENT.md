# StateSync cloud demo

This patch adds an opt-in single-origin Docker deployment. Existing Compose and local development remain unchanged. The demo uses one shared workspace protected by HTTP Basic authentication and a signed HTTPS-only cookie for browser WebSocket access. It is not multi-user authentication. Use synthetic data only. Cached working state remains on authorized devices even after access expires; do not use shared/public computers.

## Local verification (Windows CMD, repository root)

```
node --test server/deployment/access.test.node.js
npm --prefix server run test
npm --prefix client run test -- --maxWorkers=1
npm --prefix client run lint
npm --prefix client run build
docker compose config
docker build -f Dockerfile.cloud -t statesync-cloud .
```

The cloud container requires HTTPS at the hosting proxy and is not a replacement for local Compose. The schema initializer is for a new dedicated PostgreSQL database only. Do not manually run schema.sql or the historical migrations before the first deployment. It uses an advisory transaction lock and a version marker; later schema changes require new explicit migrations.

## Render setup (manual)

1. Create a fresh Neon PostgreSQL 16 database and copy its direct connection URL including TLS options. Do not paste credentials into chat or commit them.
2. Create a Render Key Value instance in the same region as the web service, if the free plan is available. Copy the internal URL. If unavailable, omit REDIS_URL; the existing single-instance realtime hub has a local fallback.
3. Create a Render Web Service from the GitHub repository. Choose Docker runtime, repository root, Dockerfile path `./Dockerfile.cloud`, free instance if available, health check `/api/health`.
4. Set secret environment variables `DATABASE_URL`, `DEMO_PASSWORD` (at least 24 characters, randomly generated), and `REDIS_URL` if available. Render supplies PORT and RENDER_EXTERNAL_URL; if the latter is absent set DEMO_ORIGIN to the exact HTTPS service origin. Do not add these values to source control. The image sets STATESYNC_CLOUD=true.
5. Deploy. Startup initializes the empty database before accepting traffic. If initialization fails, inspect logs; do not delete existing tables to bypass the guard.
6. Open the HTTPS service in a browser. Enter username `demo` and the generated password. Test on both laptop and phone. Verify unauthenticated API access returns 401, public health returns 200, authenticated database health returns 200, and Devices WebSocket connects. Verify a direct editor URL and service worker updates, offline recovery, conflicts and automatic synchronization.

The free hosting service may sleep; allow time for cold starts. The access gate is a demo safeguard, not a production identity system or rate limiter. Do not distribute the password publicly. Rotate the password to invalidate existing signed cookies (browser cached credentials may require closing the browser). Monitor database quota and history growth.
