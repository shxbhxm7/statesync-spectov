export const ENGINE_CONFIG = Object.freeze({
  BATCH_SIZE: 50,
  WAKE_DELAY_MS: 500,
  RECOVERY_DELAY_MS: 5000,
  MAX_TIMER_DELAY_MS: 2_147_483_647,
});

export const ENGINE_STATUS = Object.freeze({
  STOPPED: "stopped",
  IDLE: "idle",
  ACQUIRING_LOCK: "acquiring_lock",
  SYNCING: "syncing",
  OFFLINE: "offline",
  WAITING: "waiting",
  ERROR: "error",
});

export function createEngineState() {
  return {
    status: ENGINE_STATUS.STOPPED,
    running: false,
    online: null,
    activeSnapshot: null,
    nextRetryAt: null,
    lastResult: null,
    lastError: null,
    lastSyncAt: null,
  };
}
