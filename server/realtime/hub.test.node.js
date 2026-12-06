import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {createRealtimeHub} from './hub.js';
const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002';
test('realtime presence and events are workspace scoped', {timeout:10000}, async()=>{
 const server=createServer();
 const hub=createRealtimeHub(server,{redisUrl:null,resolveSocket:async req=>[A,B].includes(req.headers['x-test-workspace'])?req.headers['x-test-workspace']:null});
 server.listen(0,'127.0.0.1'); await once(server,'listening');
 const url=`ws://127.0.0.1:${server.address().port}/ws`;
 const sockets=[];
 async function connect(id,workspace){
  const ws=new WebSocket(`${url}?deviceId=${id}`,{headers:{'x-test-workspace':workspace}}); sockets.push(ws);
  const messages=[]; ws.on('message',raw=>messages.push(JSON.parse(raw))); await once(ws,'open'); return messages;
 }
 try {
  const a=await connect('device-a',A),b=await connect('device-b',B);
  hub.notifySnapshot(A); await new Promise(r=>setTimeout(r,100));
  assert.ok(a.some(m=>m.type==='sessions.changed')); assert.ok(!b.some(m=>m.type==='sessions.changed'));
  assert.ok(a.some(m=>m.type==='presence')); assert.ok(b.some(m=>m.type==='presence'));
  assert.ok(a.filter(m=>m.type==='presence').every(m=>!m.deviceIds.includes('device-b')));
  assert.ok(b.filter(m=>m.type==='presence').every(m=>!m.deviceIds.includes('device-a')));
  const denied=new WebSocket(`${url}?deviceId=denied`); sockets.push(denied);
  const [error]=await once(denied,'error'); assert.match(error.message,/401/);
 } finally {for(const ws of sockets)ws.terminate(); await new Promise(r=>server.close(r));}
});
