import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
const hash = s => createHash('sha256').update(s).digest('hex');
const COOKIE = '__Host-statesync_workspace';
export function createWorkspaceSessions(pool, { secret, now = Date.now }) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('Session secret must contain at least 32 characters');
  const sign = s => createHmac('sha256', secret).update(s).digest('hex');
  function issue(id, expires) {
    const payload = `${id}.${expires}`;
    return `${payload}.${sign(payload)}`;
  }
  function verify(token) {
    const [id, expiry, sig, extra] = String(token || '').split('.');
    if (extra !== undefined || !/^[0-9a-f-]{36}$/.test(id) || !/^\d+$/.test(expiry || '') || !/^[0-9a-f]{64}$/.test(sig || '') || Number(expiry) <= now()) return null;
    return timingSafeEqual(Buffer.from(sig,'hex'), Buffer.from(sign(`${id}.${expiry}`),'hex')) ? id : null;
  }
  async function resolve(req) {
    const token = (req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith(`${COOKIE}=`))?.slice(COOKIE.length+1);
    const id = verify(token);
    if (!id) return null;
    const {rows} = await pool.query("SELECT id FROM workspaces WHERE id=$1 AND kind='demo' AND expires_at>now()",[id]);
    return rows[0]?.id || null;
  }
  async function create() {
    const id = randomUUID(), expires = now()+48*3600000;
    await pool.query("DELETE FROM workspaces WHERE kind='demo' AND expires_at<=now()");
    await pool.query("INSERT INTO workspaces(id,kind,expires_at) VALUES($1,'demo',$2)",[id,new Date(expires)]);
    return {id, token:issue(id,expires)};
  }
  async function pair(id) {
    const code = randomBytes(6).toString('hex');
    const {rows} = await pool.query("INSERT INTO workspace_pairing_codes(code_hash,workspace_id,expires_at) SELECT $1,id,LEAST(expires_at,now()+interval '15 minutes') FROM workspaces WHERE id=$2 AND kind='demo' AND expires_at>now() RETURNING workspace_id",[hash(code),id]);
    return rows.length ? code : null;
  }
  async function join(code) {
    if (typeof code !== 'string' || !/^[a-f0-9]{12}$/.test(code)) return null;
    const {rows} = await pool.query("DELETE FROM workspace_pairing_codes p USING workspaces w WHERE p.code_hash=$1 AND p.workspace_id=w.id AND p.expires_at>now() AND w.kind='demo' AND w.expires_at>now() RETURNING w.id,w.expires_at",[hash(code)]);
    if (!rows.length) return null;
    return {id:rows[0].id,token:issue(rows[0].id,new Date(rows[0].expires_at).getTime())};
  }
  function cookie(token) { return `${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=172800`; }
  return {create,resolve,pair,join,cookie,verify};
}
