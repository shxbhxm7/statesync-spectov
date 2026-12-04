import { db } from "../storage/database.js";

export async function clearSnapshotDatabase() {
  await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
    await db.snapshots.clear();
    await db.revisionCounters.clear();
  });
}
