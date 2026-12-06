import { test, expect } from 'vitest';
import { createWorkspaceScope, PRIVATE_WORKSPACE_ID } from './workspaceScope.js';
test('private storage remains unchanged and demo storage is isolated',()=>{
 const a=createWorkspaceScope('00000000-0000-4000-8000-000000000002');
 const b=createWorkspaceScope('00000000-0000-4000-8000-000000000003');
 expect(createWorkspaceScope(PRIVATE_WORKSPACE_ID).key('StateSyncDB')).toBe('StateSyncDB');
 expect(a.key('StateSyncDB')).not.toBe(b.key('StateSyncDB'));
 expect(()=>createWorkspaceScope('bad')).toThrow();
});
