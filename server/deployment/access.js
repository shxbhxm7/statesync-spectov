import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest();
const equal = (a, b) => timingSafeEqual(digest(a), digest(b));
const COOKIE = '__Host-statesync_demo';

export function createDemoAccess({ password, origin, now = Date.now }) {
  if (typeof password !== 'string' || password.length < 24) throw new Error('DEMO_PASSWORD must contain at least 24 characters');
  const expectedOrigin = new URL(origin).origin;
  if (!expectedOrigin.startsWith('https://')) throw new Error('Demo origin must use HTTPS');
  const sign = expiry => createHmac('sha256', password).update(`statesync-demo:${expiry}`).digest('hex');
  function authorized(req, { cookieOnly = false } = {}) {
    const basic = req.headers.authorization;
    if (!cookieOnly && typeof basic === 'string' && basic.startsWith('Basic ')) {
      if (equal(Buffer.from(basic.slice(6), 'base64').toString('utf8'), `demo:${password}`)) return true;
    }
    const token = (req.headers.cookie || '').split(';').map(x => x.trim()).find(x => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    const [expiry, signature, extra] = (token || '').split('.');
    return !extra && /^\d+$/.test(expiry || '') && Number(expiry) > now() && typeof signature === 'string' && equal(signature, sign(expiry));
  }
  const originAllowed = req => !req.headers.origin || req.headers.origin === expectedOrigin;
  return {
    authorized,
    verifySocket: req => req.headers.origin === expectedOrigin && authorized(req),
    middleware(req, res, next) {
      if (!originAllowed(req)) return res.status(403).end();
      if (req.method === 'GET' && req.path === '/api/health') return next();
      if (!authorized(req)) {
        res.set('Cache-Control', 'no-store');
        res.set('WWW-Authenticate', 'Basic realm="StateSync demo", charset="UTF-8"');
        return res.status(401).send('StateSync demo access required');
      }
      const expiry = String(now() + 86400000);
      res.append('Set-Cookie', `${COOKIE}=${expiry}.${sign(expiry)}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=86400`);
      return next();
    },
  };
}
