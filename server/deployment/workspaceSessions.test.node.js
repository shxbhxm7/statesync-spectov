import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceSessions} from './workspaceSessions.js';
test('signed sessions reject tampering and expiry',async()=>{
 let time=Date.now();
 const pool={query:async()=>({rows:[]})};
 const s=createWorkspaceSessions(pool,{secret:'x'.repeat(32),now:()=>time});
 const {id,token}=await s.create();
 assert.equal(s.verify(token),id);
 assert.equal(s.verify(token+'x'),null);
 assert.equal(s.verify(token+'.'),null);
 assert.equal(s.verify(token.replace(id,'00000000-0000-4000-8000-000000000001')),null);
 assert.equal(await s.resolve({headers:{cookie:s.cookie(token)}}),null);
 assert.equal(await s.join('invalid'),null);
 time+=48*3600000;
 assert.equal(s.verify(token),null);
});
