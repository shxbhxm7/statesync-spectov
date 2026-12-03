import { db } from "./database.js";

import { getSnapshotKey, matchesSnapshotIdentity } from "./snapshotIdentity.js";

export async function updateSnapshotRecord(identity, createChanges) {
  const key = getSnapshotKey(identity);

  return db.transaction("rw", db.snapshots, async () => {
    const current = await db.snapshots.get(key);

    if (!matchesSnapshotIdentity(current, identity)) {
      return false;
    }

    const changes = createChanges(current);

    if (!changes) {
      return false;
    }

    await db.snapshots.update(key, changes);

    return true;
  });
}
