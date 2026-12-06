import { WebSocketServer, WebSocket } from 'ws';
import { createClient } from 'redis';

const CHANNEL = 'statesync:session-changed:v1';
const PRESENCE = 'statesync:presence:v1';
const TTL = 45_000;
const INTERVAL = 15_000;

export function createRealtimeHub(server, { redisUrl = process.env.REDIS_URL, verifySocket } = {}) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024, ...(verifySocket ? { verifyClient: ({ req }) => verifySocket(req) } : {}) });
  const local = new Map();
  const publisher = redisUrl ? createClient({ url: redisUrl, disableOfflineQueue: true }) : null;
  const subscriber = publisher?.duplicate();
  let subscribed = false;
  for (const client of [publisher, subscriber].filter(Boolean)) {
    client.on('error', error => console.warn('Redis:', error.message));
  }
  function broadcast(message) {
    const payload = JSON.stringify(message);
    for (const socket of wss.clients) {
      if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 65536) socket.send(payload);
    }
  }
  if (publisher) {
    void publisher.connect().catch(error => console.warn('Redis publisher:', error.message));
    void subscriber.connect().then(() => subscriber.subscribe(CHANNEL, raw => {
      try { const event = JSON.parse(raw); if (event.type === 'sessions.changed') broadcast(event); } catch { /* Ignore malformed events. */ }
    })).then(() => { subscribed = true; }).catch(error => console.warn('Redis subscriber:', error.message));
  }
  async function publishPresence() {
    const now = Date.now();
    for (const [id, expires] of local) if (expires <= now) local.delete(id);
    let ids = [...local.keys()];
    if (publisher?.isReady) {
      try {
        if (local.size) await publisher.zAdd(PRESENCE, [...local].map(([value, score]) => ({ value, score })));
        await publisher.zRemRangeByScore(PRESENCE, '-inf', now);
        ids = await publisher.zRangeByScore(PRESENCE, now + 1, '+inf');
      } catch (error) { console.warn('Presence:', error.message); }
    }
    broadcast({ type: 'presence', deviceIds: ids });
  }
  wss.on('connection', (socket, request) => {
    const id = new URL(request.url, 'http://localhost').searchParams.get('deviceId');
    if (!id || id.length > 200) { socket.close(1008, 'Invalid device'); return; }
    socket.deviceId = id;
    socket.alive = true;
    socket.on('error', () => {});
    socket.on('pong', () => { socket.alive = true; local.set(id, Date.now() + TTL); });
    local.set(id, Date.now() + TTL);
    void publishPresence();
  });
  let ticking = false;
  const timer = setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try {
      for (const socket of wss.clients) {
        if (!socket.alive) { socket.terminate(); continue; }
        socket.alive = false;
        socket.ping();
      }
      await publishPresence();
    } finally { ticking = false; }
  }, INTERVAL);
  timer.unref();
  wss.on('close', () => clearInterval(timer));
  return {
    notifySnapshot() {
      const event = { type: 'sessions.changed' };
      if (publisher?.isReady && subscriber?.isReady && subscribed) {
        void publisher.publish(CHANNEL, JSON.stringify(event)).catch(() => broadcast(event));
      } else broadcast(event);
    },
  };
}
