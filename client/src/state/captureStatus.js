import { SYNC_STATUS } from "../storage/syncStatus.js";

export const CAPTURE_STATUS = Object.freeze({
  IDLE: "idle",
  LOCAL_SAVING: "local-saving",
  LOCAL_ERROR: "local-error",
  PENDING: "pending",
  SYNCING: "syncing",
  SYNCED: "synced",
  OFFLINE: "offline",
  RETRY_WAIT: "retry_wait",
  FAILED: "failed",
  CONFLICT: "conflict",
  OBSERVATION_ERROR: "observation-error",
});

export function resolveCaptureStatus({
  localStatus,
  record,
  online,
  activeSnapshot,
}) {
  if (
    localStatus === CAPTURE_STATUS.IDLE ||
    localStatus === CAPTURE_STATUS.LOCAL_SAVING ||
    localStatus === CAPTURE_STATUS.LOCAL_ERROR
  ) {
    return localStatus;
  }

  if (!record) {
    return CAPTURE_STATUS.PENDING;
  }

  switch (record.syncStatus) {
    case SYNC_STATUS.SYNCED:
      return CAPTURE_STATUS.SYNCED;

    case SYNC_STATUS.FAILED:
      return CAPTURE_STATUS.FAILED;

    case SYNC_STATUS.CONFLICT:
      return CAPTURE_STATUS.CONFLICT;

    default:
      break;
  }

  if (online === false) {
    return CAPTURE_STATUS.OFFLINE;
  }

  const isActive =
    activeSnapshot?.deviceId === record.deviceId &&
    activeSnapshot?.dashboardId === record.dashboardId &&
    activeSnapshot?.revision === record.revision &&
    activeSnapshot?.snapshotId === record.snapshot.snapshotId;

  if (isActive) {
    return CAPTURE_STATUS.SYNCING;
  }

  if (record.syncStatus === SYNC_STATUS.RETRY_WAIT) {
    return CAPTURE_STATUS.RETRY_WAIT;
  }

  return CAPTURE_STATUS.PENDING;
}
