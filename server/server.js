import 'dotenv/config';
import { createServer } from 'node:http';
import pool from './db.js';
import { createApp, PRIVATE_WORKSPACE_ID } from './app.js';
import { createRealtimeHub } from './realtime/hub.js';
import { createDemoAccess } from './deployment/access.js';
import { createCloudApp } from './deployment/cloudApp.js';
import { createWorkspaceSessions } from './deployment/workspaceSessions.js';
import { createWorkspaceAccess } from './deployment/workspaceAccess.js';
import { createRuntimeAccess } from './deployment/runtimeAccess.js';

const cloud = process.env.STATESYNC_CLOUD === 'true';
const origin = process.env.DEMO_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const privateAccess = cloud ? createDemoAccess({ password: process.env.DEMO_PASSWORD, origin }) : null;
// Public demo access is opt-in and requires the isolated cloud runtime.
const staged = cloud && process.env.STATESYNC_WORKSPACE_STAGING === 'true';
const publicDemoEnabled = staged && process.env.STATESYNC_PUBLIC_DEMO === 'true';
const sessions = staged ? createWorkspaceSessions(pool, { secret: process.env.WORKSPACE_SESSION_SECRET }) : null;
const runtime = staged ? createRuntimeAccess({ sessions, privateAccess, privateId: PRIVATE_WORKSPACE_ID, origin }) : null;
const auth = staged ? createWorkspaceAccess({ sessions, origin, enabled: publicDemoEnabled, privateAccess, privateId: PRIVATE_WORKSPACE_ID }) : null;
const resolveWorkspace = runtime?.resolveWorkspace || (() => PRIVATE_WORKSPACE_ID);
const app = createApp(pool, { resolveWorkspace, onSnapshotSaved: id => hub.notifySnapshot(id) });
const server = createServer(cloud ? createCloudApp(app, runtime || privateAccess, undefined, auth) : app);
const hub = createRealtimeHub(server, { resolveSocket: runtime?.verifySocket || (async req => !cloud || privateAccess.verifySocket(req) ? PRIVATE_WORKSPACE_ID : null) });
server.listen(process.env.PORT || 5000, () => console.log(`Server running on port ${process.env.PORT || 5000}`));
