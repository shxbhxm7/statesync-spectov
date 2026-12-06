import { WebSocketServer, WebSocket } from 'ws';
import { createClient } from 'redis';
const CHANNEL = 'statesync:workspace-events:v2';
const TTL = 45_000, INTERVAL = 15_000;
const valid = id => typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export function createRealtimeHub(server, { redisUrl = process.env.REDIS_URL, resolveSocket } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 });
  const publisher = redisUrl ? createClient({url:redisUrl,disableOfflineQueue:true}) : null;
  const subscriber = publisher?.duplicate();
  let subscribed = false;
  for (const client of [publisher,subscriber].filter(Boolean)) client.on('error', e => console.warn('Redis:',e.message));
  function broadcast(id,event) {
    for (const socket of wss.clients) if (socket.workspaceId === id && socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 65536) socket.send(JSON.stringify(event));
  }
  if (publisher) {
    void publisher.connect().catch(e=>console.warn('Redis publisher:',e.message));
    void subscriber.connect().then(()=>subscriber.subscribe(CHANNEL,raw=>{
      try { const e=JSON.parse(raw); if(valid(e.workspaceId)&&e.type==='sessions.changed') broadcast(e.workspaceId,{type:e.type}); } catch {}
    })).then(()=>{subscribed=true;}).catch(e=>console.warn('Redis subscriber:',e.message));
  }
  server.on('upgrade', async (req,socket,head)=>{
    socket.on('error',()=>{});
    try {
      const url=new URL(req.url,'http://localhost');
      const deviceId=url.searchParams.get('deviceId');
      const id=url.pathname==='/ws' && deviceId && deviceId.length<=200 ? await resolveSocket?.(req) : null;
      if (!valid(id)) { socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n'); return; }
      if(socket.destroyed) return;
      wss.handleUpgrade(req,socket,head,ws=>{
        ws.workspaceId=id; ws.deviceId=deviceId; ws.request=req; ws.alive=true;
        ws.on('error',()=>{}); ws.on('pong',()=>{ws.alive=true;});
        void presence(id);
      });
    } catch { socket.destroy(); }
  });
  async function presence(id) {
    const now=Date.now();
    let ids=[...new Set([...wss.clients].filter(s=>s.workspaceId===id && s.readyState===WebSocket.OPEN).map(s=>s.deviceId))];
    if(publisher?.isReady) {
      const key=`statesync:presence:v2:${id}`;
      try {
        if(ids.length) await publisher.zAdd(key,ids.map(value=>({value,score:now+TTL})));
        await publisher.expire(key,60);
        await publisher.zRemRangeByScore(key,'-inf',now);
        ids=await publisher.zRangeByScore(key,now+1,'+inf');
      } catch(e){console.warn('Presence:',e.message);}
    }
    broadcast(id,{type:'presence',deviceIds:ids});
  }
  let ticking=false;
  const timer=setInterval(async()=>{
    if(ticking)return; ticking=true;
    try {
      const ids=new Set();
      for(const ws of wss.clients){
        try { if(!ws.alive || await resolveSocket?.(ws.request)!==ws.workspaceId){ws.terminate();continue;} } catch {ws.terminate();continue;}
        ws.alive=false; ws.ping(); ids.add(ws.workspaceId);
      }
      for(const id of ids) await presence(id);
    } finally {ticking=false;}
  },INTERVAL);
  timer.unref();
  server.on('close',()=>{clearInterval(timer);for(const ws of wss.clients)ws.terminate();wss.close();});
  return {notifySnapshot(id){
    if(!valid(id))return;
    const event={type:'sessions.changed'};
    if(publisher?.isReady&&subscriber?.isReady&&subscribed) void publisher.publish(CHANNEL,JSON.stringify({...event,workspaceId:id})).catch(()=>broadcast(id,event));
    else broadcast(id,event);
  }};
}
