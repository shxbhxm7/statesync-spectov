import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspaceAccess} from './workspaceAccess.js';
function fixture(enabled) {
 const routes = new Map();
 const app = {use(){},get(p,h){routes.set(p,h)},post(p,h){routes.set(p,h)}};
 const sessions = {resolve:async r=>r.id||null,create:async()=>({id:'new',token:'token'}),cookie:t=>t,pair:async()=> 'code',join:async c=>c==='code'?{id:'new',token:'token'}:null};
 const access = createWorkspaceAccess({sessions,origin:'https://example.com',enabled});
 access.install(app,()=>()=>{});
 const res = {statusCode:200,status(n){this.statusCode=n;return this},sendStatus(n){return this.status(n)},json(v){this.body=v;return this},append(k,v){this.cookie=v;return this}};
 return {routes,access,res};
}
test('disabled demo creation fails closed',async()=>{const {routes,res}=fixture(false);await routes.get('/api/auth/demo')({},res);assert.equal(res.statusCode,503)});
test('enabled demo issues cookie and returns identity',async()=>{const {routes,res}=fixture(true);await routes.get('/api/auth/demo')({},res);assert.equal(res.cookie,'token');assert.equal(res.body.workspaceId,'new')});
test('pairing requires a session',async()=>{const {routes,res}=fixture(true);await routes.get('/api/auth/pair')({},res);assert.equal(res.statusCode,401)});
test('cross origin writes rejected',async()=>{const {access,res}=fixture(true);await access.middleware({method:'POST',headers:{origin:'https://evil.com'}},res,()=>assert.fail());assert.equal(res.statusCode,403)});
test('invalid pairing code rejected',async()=>{const {routes,res}=fixture(true);await routes.get('/api/auth/join')({body:{code:'bad'}},res);assert.equal(res.statusCode,400)});

test('logout expires both authentication cookies',async()=>{const {routes,res}=fixture(true);const cookies=[];res.append=(_key,value)=>{cookies.push(value);return res};await routes.get('/api/auth/logout')({},res);assert.equal(res.statusCode,204);assert.equal(cookies.length,2);assert.ok(cookies.every(c=>c.includes('Max-Age=0')));assert.ok(cookies.some(c=>c.startsWith('__Host-statesync_demo=')));assert.ok(cookies.some(c=>c.startsWith('__Host-statesync_workspace=')));});
