import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoAccess } from './access.js';
const password = 'a-long-demo-password-for-testing';
const origin = 'https://example.com';
const basic = 'Basic ' + Buffer.from(`demo:${password}`).toString('base64');
let clock = 1000;
const access = createDemoAccess({password, origin, now: () => clock});
function request(headers = {}, path = '/api/dashboards', method = 'GET') {
  const result = { status: 200, headers: {}, next: false };
  const res = { status(n) { result.status = n; return this; }, set(k,v) { result.headers[k]=v; return this; }, append(k,v) { result.headers[k]=v; return this; }, end() {}, send() {} };
  access.middleware({headers,path,method},res,()=>{result.next=true;});
  return result;
}
test('demo access gates HTTP and WebSocket', () => {
  assert.equal(request().status,401);
  assert.equal(request({},'/api/health').next,true);
  assert.equal(request({},'/api/health','POST').status,401);
  assert.equal(request({authorization:basic,origin:'https://evil.example'}).status,403);
  const valid = request({authorization:basic});
  assert.equal(valid.next,true);
  const cookie = valid.headers['Set-Cookie'].split(';')[0];
  assert.equal(request({cookie}).next,true);
  assert.equal(access.verifySocket({headers:{cookie,origin}}),true);
  assert.equal(access.verifySocket({headers:{cookie,origin:'https://evil.example'}}),false);
  assert.equal(access.verifySocket({headers:{origin}}),false);
  assert.equal(request({cookie:cookie+'x'}).status,401);
  clock += 86400001;
  assert.equal(request({cookie}).status,401);
  assert.throws(()=>createDemoAccess({password:'short',origin}));
});
