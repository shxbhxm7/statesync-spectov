import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { makeSnapshot } from "../test/snapshotFixture.js";
import { clearSnapshotDatabase } from "../test/clearSnapshotDatabase.js";
import { toStateRequest, restoreSnapshot } from "../state/snapshot.js";
import { parseRemoteSession, restoreRemoteSession } from "./remoteSessionService.js";
import { getLocalSnapshot, saveLocalSnapshot, deleteLocalSnapshot } from "../storage/snapshotStorage.js";

const destination = { deviceId: "destination", deviceName: "Destination" };
function remote() {
  const snapshot = makeSnapshot({ deviceId: "source" });
  snapshot.state.document.unsavedChanges = 4;
  snapshot.state.workflow.step = 2;
  snapshot.state.ui.scrollPosition = 450;
  const request = toStateRequest(snapshot, 15);
  return parseRemoteSession({ device_id: request.deviceId, dashboard_id: request.dashboardId, state: request.state, revision: 15 });
}
beforeEach(clearSnapshotDatabase);
afterEach(clearSnapshotDatabase);
describe("Cross-device restoration", () => {
  it("rejects incompatible remote state", () => {
    expect(parseRemoteSession({ state: {} })).toBeNull();
  });
  it("preserves working state and allocates destination identity", async () => {
    const source = remote();
    const record = await restoreRemoteSession(source, destination);
    expect(record.revision).toBe(1);
    expect(record.syncStatus).toBe("pending");
    expect(record.snapshot.deviceId).toBe(destination.deviceId);
    expect(record.snapshot.snapshotId).not.toBe(source.snapshot.snapshotId);
    expect(restoreSnapshot(record.snapshot)).toEqual(restoreSnapshot(source.snapshot));
    expect(await getLocalSnapshot(destination.deviceId, 1)).toEqual(record);
  });
  it("never overwrites an existing local session", async () => {
    const local = await saveLocalSnapshot(makeSnapshot({ deviceId: destination.deviceId }));
    await expect(restoreRemoteSession(remote(), destination)).rejects.toThrow("Local working state already exists");
    expect(await getLocalSnapshot(destination.deviceId, 1)).toEqual(local);
  });
  it("allows only one concurrent import", async () => {
    const results = await Promise.allSettled([restoreRemoteSession(remote(), destination), restoreRemoteSession(remote(), destination)]);
    expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  });
  it("preserves the destination revision counter after deletion", async () => {
    await saveLocalSnapshot(makeSnapshot({ deviceId: destination.deviceId }));
    await deleteLocalSnapshot(destination.deviceId, 1);
    expect((await restoreRemoteSession(remote(), destination)).revision).toBe(2);
  });
  it("rejects importing a session from the same device", async () => {
    await expect(restoreRemoteSession(remote(), { ...destination, deviceId: "source" })).rejects.toThrow("current device");
  });
});
