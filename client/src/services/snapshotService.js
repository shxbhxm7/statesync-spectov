import { saveState } from "../api.js";

import {
  toStateRequest,
} from "../state/snapshot.js";

import {
  isValidSnapshotRevision,
} from "@statesync/shared/snapshotRevision.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
  markSnapshotSynced,
} from "../storage/snapshotStorage.js";

export function persistLocally(snapshot) {
  return saveLocalSnapshot(snapshot);
}

export async function synchronizeSnapshot(snapshot) {
  if (!navigator.onLine) {
    throw new Error("Device is offline");
  }

  const record = await getLocalSnapshot(
    snapshot.deviceId,
    snapshot.dashboardId,
  );

  // A newer local snapshot has superseded this capture.
  if (
    !record ||
    record.snapshot.snapshotId !== snapshot.snapshotId
  ) {
    return null;
  }

  if (!isValidSnapshotRevision(record.revision)) {
    throw new Error(
      "Snapshot has no valid synchronization revision",
    );
  }

  const response = await saveState(
    toStateRequest(record.snapshot, record.revision),
  );

  await markSnapshotSynced(
    record.snapshot,
    record.revision,
  );

  return response;
}