import 'dotenv/config';
import { createServer } from 'node:http';
import pool from './db.js';
import { createApp } from './app.js';
import { createRealtimeHub } from './realtime/hub.js';

const PORT = process.env.PORT || 5000;
const app = createApp(pool, { onSnapshotSaved: () => hub.notifySnapshot() });
const server = createServer(app);
const hub = createRealtimeHub(server);
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
