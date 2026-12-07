export const LOGOUT_WARNING = "Switch workspace? Recent edits must be captured locally before leaving. Local drafts remain on this device, but unsynchronized work is not available on another device. Keep access to your current workspace before leaving.";

// Never end a workspace session if the active editor cannot flush its local writes.
export async function performWorkspaceLogout({ confirm, prepare, leave }) {
  if (!confirm(LOGOUT_WARNING)) return false;
  await prepare?.();
  await leave();
  return true;
}
