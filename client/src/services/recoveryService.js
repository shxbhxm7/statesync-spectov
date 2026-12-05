import { getStateSessions, preserveState } from "../api.js";
import { parseRemoteSession } from "./remoteSessionService.js";
import { getDeviceId, getDeviceName } from "../state/deviceId.js";
import { toStateRequest } from "../state/snapshot.js";
import { createId } from "../utils/createId.js";
import {
  getLocalSnapshot,
  saveLocalSnapshot,
} from "../storage/snapshotStorage.js";
import {
  getSnapshotIdentity,
  matchesSnapshotIdentity,
} from "../storage/snapshotIdentity.js";

export async function reviewRecovery(session) {
  const deviceId = getDeviceId();
  const dashboardId = session.snapshot.dashboardId;
  const [local, rows] = await Promise.all([
    getLocalSnapshot(deviceId, dashboardId),
    getStateSessions(),
  ]);
  const current = rows
    .map(parseRemoteSession)
    .find(
      (row) =>
        row?.snapshot.deviceId === deviceId &&
        row.snapshot.dashboardId === dashboardId,
    );
  return { session, local, current };
}

export async function resolveRecovery(review, choice) {
  if (!["local", "selected"].includes(choice))
    throw new Error("Choose a version explicitly");
  const { session, local, current } = review;
  const deviceId = getDeviceId();
  const latest = await reviewRecovery(session);
  if (
    latest.current?.revision !== current?.revision ||
    latest.current?.snapshot.snapshotId !== current?.snapshot.snapshotId
  ) {
    throw new Error("Server session changed. Review again.");
  }
  if (
    local
      ? !matchesSnapshotIdentity(latest.local, getSnapshotIdentity(local))
      : latest.local
  ) {
    throw new Error("Local session changed. Review again.");
  }
  if (choice === "local" && !local) throw new Error("No local version exists");
  // Archive before any replacement. A failed archive leaves local state untouched.
  if (local)
    await preserveState(toStateRequest(local.snapshot, local.revision));
  const source = choice === "local" ? local.snapshot : session.snapshot;
  return saveLocalSnapshot(
    {
      ...source,
      deviceId,
      snapshotId: createId(),
      state: {
        ...source.state,
        deviceName: getDeviceName(),
        capturedAt: new Date().toISOString(),
      },
    },
    {
      requireAbsent: !local,
      expectedIdentity: local ? getSnapshotIdentity(local) : undefined,
      revisionFloor: current?.revision ?? 0,
    },
  );
}
