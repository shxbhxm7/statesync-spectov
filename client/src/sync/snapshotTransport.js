import { saveState } from "../api.js";

import { toStateRequest } from "../state/snapshot.js";

import { isValidSnapshotRevision } from "@statesync/shared/snapshotRevision.js";

export async function uploadSnapshot(record, { signal } = {}) {
  if (!isValidSnapshotRevision(record?.revision)) {
    throw new Error("Snapshot has no valid synchronization revision");
  }

  const request = toStateRequest(record.snapshot, record.revision);

  return saveState(request, { signal });
}
