import {
  saveLocalSnapshot,
  getLocalSnapshot,
  markSnapshotSynced,
} from "../storage/snapshotStorage.js";

import { uploadSnapshot } from "../sync/snapshotTransport.js";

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

  if (!record || record.snapshot.snapshotId !== snapshot.snapshotId) {
    return null;
  }

  const response = await uploadSnapshot(record);

  await markSnapshotSynced(record.snapshot, record.revision);

  return response;
}
