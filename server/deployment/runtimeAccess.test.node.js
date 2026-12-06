import test from 'node:test';
import assert from 'node:assert/strict';
import {createRuntimeAccess} from './runtimeAccess.js';
import {createDemoAccess} from './access.js';
const origin='https://example.com',password='a-long-private-password-for-tests';
const privateAccess=createDemoAccess({password,origin});
const authorization='Basic '+Buffer.from('demo:'+password).toString('base64');
let privateCookie;
privateAccess.middleware({headers:{authorization},method:'POST'}, {append(_key,value){privateCookie=value.split(';')[0]}},()=>{});
const access=createRuntimeAccess({origin,privateAccess,privateId:'private',sessions:{resolve:async req=>req.headers.cookie.endsWith('=valid')?'demo':null}});
test('runtime identity rejects anonymous and invalid demo cookies even with private credentials',async()=>{
 assert.equal(await access.resolveWorkspace({headers:{}}),null);
 assert.equal(await access.resolveWorkspace({headers:{authorization,cookie:privateCookie,'x-statesync-workspace':'private'}}),'private');
 assert.equal(await access.resolveWorkspace({headers:{authorization,cookie:'__Host-statesync_workspace=valid','x-statesync-workspace':'demo'}}),'demo');
 assert.equal(await access.resolveWorkspace({headers:{authorization,cookie:'__Host-statesync_workspace=invalid'}}),null);
});
test('socket requires exact origin and authenticated workspace',async()=>{
 assert.equal(await access.verifySocket({url:'/ws?workspaceId=private',headers:{authorization,cookie:privateCookie,origin}}),'private');
 assert.equal(await access.verifySocket({headers:{authorization,origin:'https://evil.example'}}),null);
 assert.equal(await access.verifySocket({headers:{origin}}),null);
});

test('stale tab cannot use a different authenticated workspace', async()=>{
 const headers={authorization,cookie:'__Host-statesync_workspace=valid','x-statesync-workspace':'private',origin};
 assert.equal(await access.resolveWorkspace({headers}),null);
 assert.equal(await access.verifySocket({headers,url:'/ws?workspaceId=private'}),null);
 assert.equal(await access.verifySocket({headers,url:'/ws?workspaceId=demo'}),'demo');
 assert.equal(await access.resolveWorkspace({headers:{authorization}}),null);
});

test('cached Basic credentials cannot silently sign in after logout',async()=>{assert.equal(await access.resolveWorkspace({headers:{authorization,'x-statesync-workspace':'private'}}),null);assert.equal(await access.verifySocket({url:'/ws?workspaceId=private',headers:{authorization,origin}}),null);});
