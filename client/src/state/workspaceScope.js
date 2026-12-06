export const PRIVATE_WORKSPACE_ID = '00000000-0000-4000-8000-000000000001';
const valid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
// Fixed for the lifetime of this document. Switching requires a full reload.
export function createWorkspaceScope(id = PRIVATE_WORKSPACE_ID) {
  if (!valid(id)) throw new Error('Invalid workspace identity');
  return Object.freeze({ id, key: name => id === PRIVATE_WORKSPACE_ID ? name : `${name}:${id}` });
}
export const workspace = createWorkspaceScope(globalThis.__STATESYNC_WORKSPACE_ID__);
