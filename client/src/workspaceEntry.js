const KEY = 'statesync:entry:v1';
const PRIVATE = '00000000-0000-4000-8000-000000000001';
export async function authRequest(action, body, workspaceId) {
  const response = await fetch(`/api/auth/${action}`, { method: body === undefined ? 'GET' : 'POST', cache: 'no-store', credentials: 'same-origin', headers: { ...(body === undefined ? {} : {'Content-Type':'application/json'}), ...(workspaceId ? {'X-StateSync-Workspace':workspaceId} : {}) }, ...(body === undefined ? {} : {body:JSON.stringify(body)}) });
  if (!response.ok) {
    const error = new Error(`Request failed (${response.status}). Please try again.`);
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}
export function rememberEntry(entry) { sessionStorage.setItem(KEY, JSON.stringify(entry)); }
export async function discoverEntry() {
  let response;
  try { response = await fetch('/api/auth/session', {cache:'no-store',credentials:'same-origin'}); }
  catch (error) { if (!navigator.onLine) { const cached = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (cached?.workspaceId) return cached; } throw error; }
  if (response.status === 404) return {workspaceId:PRIVATE,kind:'legacy'};
  if (!response.ok) throw new Error('Unable to verify workspace.');
  const entry = await response.json(); rememberEntry(entry); return entry;
}
export function enterWorkspace(entry) { rememberEntry(entry); location.replace('/'); }

export async function leaveWorkspace() {
  await authRequest('logout', {});
  sessionStorage.removeItem(KEY);
  location.replace('/');
}
