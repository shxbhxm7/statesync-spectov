export function normalizePairingCode(value) {
  const code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return /^[0-9a-f]{12}$/.test(code) ? code : null;
}
export function describeEntryError(action, error, online = true) {
  if (!online) return 'You are offline. Reconnect and try again.';
  if (error?.status === 429) return 'Too many attempts. Please try again later.';
  if (action === 'join' && error?.status === 400) return 'This pairing code is invalid, expired or already used. Generate a new code in Settings.';
  if (action === 'private' && error?.status === 401) return 'Incorrect password. Please try again.';
  if (error?.status === 403) return 'Workspace access was denied. Reload the page and try again.';
  if (error?.status >= 500) return 'StateSync is temporarily unavailable. Please try again shortly.';
  return 'Unable to open the workspace. Check your connection and try again.';
}
