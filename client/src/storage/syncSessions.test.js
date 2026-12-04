import "fake-indexeddb/auto";

import { beforeEach, describe, expect, it } from "vitest";

import { db } from "./database.js";

import { saveLocalSnapshot } from "./snapshotStorage.js";

import { acknowledgeSnapshot, markSnapshotFailed } from "./syncQueue.js";

import { getSnapshotIdentity } from "./snapshotIdentity.js";

import { SYNC_STATUS } from "./syncStatus.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

import {
  getSyncSessions,
  sortSyncSessions,
  toSyncSession,
} from "./syncSessions.js";

describe("Synchronization session read model", () => {
  beforeEach(async () => {
    await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
      await db.snapshots.clear();
      await db.revisionCounters.clear();
    });
  });

  it("returns an empty list for an empty queue", async () => {
    expect(await getSyncSessions()).toEqual([]);
  });

  it("exposes session identity and presentation data", async () => {
    const record = await saveLocalSnapshot(
      makeSnapshot({
        dashboardId: 2,
        title: "Sales Dashboard",
      }),
    );

    const session = toSyncSession(record);

    expect(session).toMatchObject({
      ...getSnapshotIdentity(record),
      title: "Sales Dashboard",
      syncStatus: SYNC_STATUS.PENDING,
      attemptCount: 0,
    });
  });

  it("does not expose the full snapshot payload", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    const session = toSyncSession(record);

    expect(session).not.toHaveProperty("snapshot");
    expect(session).not.toHaveProperty("widgets");
    expect(session).not.toHaveProperty("state");
  });

  it("returns multiple dashboard sessions", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    await saveLocalSnapshot(makeSnapshot({ dashboardId: 2 }));

    expect(await getSyncSessions()).toHaveLength(2);
  });

  it("returns only the latest stored revision", async () => {
    await saveLocalSnapshot(makeSnapshot({ title: "Old title" }));

    const latest = await saveLocalSnapshot(
      makeSnapshot({ title: "New title" }),
    );

    const sessions = await getSyncSessions();

    expect(sessions).toHaveLength(1);

    expect(sessions[0]).toMatchObject({
      title: "New title",
      revision: latest.revision,
    });
  });

  it("returns acknowledged synchronization status", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    await acknowledgeSnapshot(getSnapshotIdentity(record));

    const [session] = await getSyncSessions();

    expect(session.syncStatus).toBe(SYNC_STATUS.SYNCED);
  });

  it("prioritizes failed sessions", async () => {
    await saveLocalSnapshot(makeSnapshot({ dashboardId: 1 }));

    const failed = await saveLocalSnapshot(makeSnapshot({ dashboardId: 2 }));

    await markSnapshotFailed(
      getSnapshotIdentity(failed),
      new Error("Upload failed"),
    );

    const sessions = await getSyncSessions();

    expect(sessions[0].dashboardId).toBe(2);
    expect(sessions[0].syncStatus).toBe(SYNC_STATUS.FAILED);
  });

  it("sorts all statuses by attention priority", () => {
    const statuses = [
      SYNC_STATUS.SYNCED,
      SYNC_STATUS.PENDING,
      SYNC_STATUS.FAILED,
      SYNC_STATUS.CONFLICT,
      SYNC_STATUS.RETRY_WAIT,
    ];

    const sessions = statuses.map((syncStatus) => ({
      syncStatus,
      updatedAt: 100,
    }));

    expect(
      sortSyncSessions(sessions).map((session) => session.syncStatus),
    ).toEqual([
      SYNC_STATUS.CONFLICT,
      SYNC_STATUS.FAILED,
      SYNC_STATUS.RETRY_WAIT,
      SYNC_STATUS.PENDING,
      SYNC_STATUS.SYNCED,
    ]);
  });

  it("sorts equally prioritized sessions by recency", () => {
    const sessions = [
      {
        syncStatus: SYNC_STATUS.PENDING,
        updatedAt: 100,
      },
      {
        syncStatus: SYNC_STATUS.PENDING,
        updatedAt: 200,
      },
    ];

    expect(sortSyncSessions(sessions)[0].updatedAt).toBe(200);
  });

  it("does not mutate the input session array", () => {
    const sessions = [
      {
        syncStatus: SYNC_STATUS.SYNCED,
        updatedAt: 100,
      },
      {
        syncStatus: SYNC_STATUS.FAILED,
        updatedAt: 200,
      },
    ];

    const original = [...sessions];

    sortSyncSessions(sessions);

    expect(sessions).toEqual(original);
  });
});
