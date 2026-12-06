// A demo cookie takes precedence over a cached Basic credential. Never fall
// back to private access when a demo cookie is present but invalid.
export function createRuntimeAccess({ sessions, privateAccess, privateId, origin }) {
  const expected = new URL(origin).origin;
  const resolveWorkspace = async req => {
    const hasDemo = (req.headers.cookie || '').split(';').some(s => s.trim().startsWith('__Host-statesync_workspace='));
    if (hasDemo) return sessions.resolve(req);
    return privateAccess.authorized(req) ? privateId : null;
  };
  return {
    resolveWorkspace,
    async verifySocket(req) {
      if (req.headers.origin !== expected) return null;
      return resolveWorkspace(req);
    },
    middleware(req,res,next) {
      if (req.headers.origin && req.headers.origin !== expected) return res.sendStatus(403);
      if (!['GET','HEAD','OPTIONS'].includes(req.method) && req.headers.origin !== expected) return res.sendStatus(403);
      next();
    }
  };
}
