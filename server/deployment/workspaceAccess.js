import {createDemoLimiter} from './demoLimits.js';
export function createWorkspaceAccess({ sessions, origin, enabled = false, privateAccess, privateId }) {
  const allow = createDemoLimiter();
  const expected = new URL(origin).origin;
  if (!expected.startsWith('https://')) throw new Error('HTTPS required');
  // Private authentication is deliberately retained through the existing Basic access layer until the private-session UI is implemented.
  const resolveWorkspace = req => sessions.resolve(req);
  const middleware = async (req, res, next) => {
    if (req.headers.origin && req.headers.origin !== expected) return res.sendStatus(403);
    if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers.origin !== expected) return res.sendStatus(403);
    next();
  };
  function install(app, json) {
    app.use('/api/auth', json({limit:'4kb'}));
    app.get('/api/auth/session', async (req,res) => {
      const id = await resolveWorkspace(req);
      const hasDemo = (req.headers?.cookie || '').split(';').some(s => s.trim().startsWith('__Host-statesync_workspace='));
      const isPrivate = !hasDemo && privateAccess?.authorized(req, { cookieOnly: true });
      res.json({workspaceId:id || (isPrivate ? privateId : null), kind:id?'demo':isPrivate?'private':null, enabled});
    });
    // Public creation and pairing remain disabled until quotas and workspace-scoped browser storage are ready.
    const gated = (action, handler) => async (req,res) => {
      if (!enabled) return res.status(503).json({error:'Workspace entry not enabled'});
      if (!allow(action)) return res.status(429).json({error:'Too many requests; try again later'});
      return handler(req,res);
    };
    const enter = (res, session) => { res.append('Set-Cookie',sessions.cookie(session.token)); return res.json({workspaceId:session.id,kind:'demo'}); };
    app.post('/api/auth/private', async (req,res) => {
      if (!allow('private')) return res.status(429).json({error:'Too many requests; try again later'});
      if (!privateAccess || typeof req.body?.password !== 'string') return res.sendStatus(401);
      const credential = {...req, headers:{authorization:'Basic '+Buffer.from('demo:'+req.body.password).toString('base64')}};
      if (!privateAccess.authorized(credential)) return res.sendStatus(401);
      res.append('Set-Cookie','__Host-statesync_workspace=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
      return privateAccess.middleware(credential,res,()=>res.json({workspaceId:privateId,kind:'private'}));
    });
    app.post('/api/auth/demo', gated('demo', async (req,res) => {
      const id = await resolveWorkspace(req);
      return id ? res.json({workspaceId:id,kind:'demo'}) : enter(res,await sessions.create());
    }));
    app.post('/api/auth/pair', gated('pair', async (req,res) => {
      const id = await resolveWorkspace(req);
      if (!id || req.headers?.['x-statesync-workspace'] !== id) return res.sendStatus(401);
      const code = await sessions.pair(id);
      return code ? res.json({code}) : res.sendStatus(401);
    }));
    app.post('/api/auth/join', gated('join', async (req,res) => {
      const session = await sessions.join(req.body?.code);
      return session ? enter(res,session) : res.status(400).json({error:'Invalid or expired pairing code'});
    }));
    app.post('/api/auth/logout', (_req,res) => {
      res.append('Set-Cookie','__Host-statesync_workspace=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
      res.append('Set-Cookie','__Host-statesync_demo=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0');
      res.sendStatus(204);
    });
  }
  return {middleware,install,resolveWorkspace};
}
