export const SYNC_STATUS = Object.freeze({
  PENDING: "pending",
  SYNCED: "synced",
  RETRY_WAIT: "retry_wait",
  FAILED: "failed",
  CONFLICT: "conflict",
});

export function createRetryMetadata() {
  return {
    attemptCount: 0,
    nextRetryAt: 0,
    lastError: null,
  };
}
