import 'dotenv/config';
import { createServer } from 'node:http';
import pool from './db.js';
import { createApp } from './app.js';
import { createRealtimeHub } from './realtime/hub.js';

import { createDemoAccess } from './deployment/access.js';
import { createCloudApp } from './deployment/cloudApp.js';

const cloud = process.env.STATESYNC_CLOUD === 'true';
const access = cloud ? createDemoAccess({ password: process.env.DEMO_PASSWORD, origin: process.env.DEMO_ORIGIN || process.env.RENDER_EXTERNAL_URL }) : null;
const PORT = process.env.PORT || 5000;
const app = createApp(pool, { onSnapshotSaved: () => hub.notifySnapshot() });
const server = createServer(cloud ? createCloudApp(app, access) : app);
const hub = createRealtimeHub(server, { verifySocket: access?.verifySocket });
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
