import test from 'node:test';
import assert from 'node:assert/strict';
import {createRuntimeAccess} from './runtimeAccess.js';
import {createDemoAccess} from './access.js';
const origin='https://example.com',password='a-long-private-password-for-tests';
const privateAccess=createDemoAccess({password,origin});
const authorization='Basic '+Buffer.from('demo:'+password).toString('base64');
const access=createRuntimeAccess({origin,privateAccess,privateId:'private',sessions:{resolve:async req=>req.headers.cookie.endsWith('=valid')?'demo':null}});
test('runtime identity rejects anonymous and invalid demo cookies even with private credentials',async()=>{
 assert.equal(await access.resolveWorkspace({headers:{}}),null);
 assert.equal(await access.resolveWorkspace({headers:{authorization}}),'private');
 assert.equal(await access.resolveWorkspace({headers:{authorization,cookie:'__Host-statesync_workspace=valid'}}),'demo');
 assert.equal(await access.resolveWorkspace({headers:{authorization,cookie:'__Host-statesync_workspace=invalid'}}),null);
});
test('socket requires exact origin and authenticated workspace',async()=>{
 assert.equal(await access.verifySocket({headers:{authorization,origin}}),'private');
 assert.equal(await access.verifySocket({headers:{authorization,origin:'https://evil.example'}}),null);
 assert.equal(await access.verifySocket({headers:{origin}}),null);
});
