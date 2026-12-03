import "fake-indexeddb/auto";

import Dexie from "dexie";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createDatabase, VERSION_1_SCHEMA } from "./database.js";

import { SYNC_STATUS } from "./syncStatus.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

describe("IndexedDB schema migration", () => {
  let databaseName;
  let legacyDatabase;
  let upgradedDatabase;

  beforeEach(() => {
    databaseName = `StateSyncMigration-${crypto.randomUUID()}`;
  });

  afterEach(async () => {
    legacyDatabase?.close();
    upgradedDatabase?.close();

    await Dexie.delete(databaseName);
  });

  async function seedLegacyDatabase(records = []) {
    legacyDatabase = new Dexie(databaseName);

    legacyDatabase.version(1).stores(VERSION_1_SCHEMA);

    await legacyDatabase.open();

    await legacyDatabase.snapshots.bulkPut(records);

    legacyDatabase.close();
  }

  async function upgradeDatabase() {
    upgradedDatabase = createDatabase(databaseName);

    await upgradedDatabase.open();

    return upgradedDatabase;
  }

  function makeLegacyRecord({
    dashboardId = 1,
    syncStatus = SYNC_STATUS.PENDING,
    deviceId = "migration-device",
  } = {}) {
    const snapshot = makeSnapshot({
      dashboardId,
      deviceId,
    });

    return {
      deviceId,
      dashboardId,
      snapshot,
      syncStatus,
      updatedAt: 1000,
      syncedAt: syncStatus === SYNC_STATUS.SYNCED ? 2000 : null,
    };
  }

  it("creates the latest schema for new databases", async () => {
    const database = await upgradeDatabase();

    expect(database.verno).toBe(2);

    expect(database.tables.map((table) => table.name)).toEqual(
      expect.arrayContaining(["snapshots", "revisionCounters"]),
    );
  });

  it("upgrades an empty version 1 database", async () => {
    await seedLegacyDatabase();

    const database = await upgradeDatabase();

    expect(database.verno).toBe(2);

    expect(await database.snapshots.count()).toBe(0);

    expect(await database.revisionCounters.count()).toBe(0);
  });

  it("preserves synchronized snapshots", async () => {
    const original = makeLegacyRecord({
      syncStatus: SYNC_STATUS.SYNCED,
    });

    await seedLegacyDatabase([original]);

    const database = await upgradeDatabase();

    const migrated = await database.snapshots.get([
      original.deviceId,
      original.dashboardId,
    ]);

    expect(migrated).toMatchObject({
      ...original,
      revision: 0,
      attemptCount: 0,
      nextRetryAt: 0,
      lastError: null,
    });
  });

  it("preserves pending snapshots", async () => {
    const original = makeLegacyRecord();

    await seedLegacyDatabase([original]);

    const database = await upgradeDatabase();

    const migrated = await database.snapshots.get([
      original.deviceId,
      original.dashboardId,
    ]);

    expect(migrated).toMatchObject({
      ...original,
      revision: 1,
      attemptCount: 0,
      nextRetryAt: 0,
      lastError: null,
    });
  });

  it("initializes revision counters correctly", async () => {
    const records = [
      makeLegacyRecord({
        dashboardId: 2,
        syncStatus: SYNC_STATUS.SYNCED,
      }),

      makeLegacyRecord({
        dashboardId: 6,
      }),
    ];

    await seedLegacyDatabase(records);

    const database = await upgradeDatabase();

    expect(
      await database.revisionCounters.get(["migration-device", 2]),
    ).toEqual({
      deviceId: "migration-device",
      dashboardId: 2,
      lastRevision: 0,
    });

    expect(
      await database.revisionCounters.get(["migration-device", 6]),
    ).toEqual({
      deviceId: "migration-device",
      dashboardId: 6,
      lastRevision: 1,
    });
  });

  it("preserves multiple device-dashboard sessions", async () => {
    const records = [
      makeLegacyRecord({
        dashboardId: 1,
        deviceId: "device-a",
      }),

      makeLegacyRecord({
        dashboardId: 2,
        deviceId: "device-a",
      }),

      makeLegacyRecord({
        dashboardId: 1,
        deviceId: "device-b",
      }),
    ];

    await seedLegacyDatabase(records);

    const database = await upgradeDatabase();

    expect(await database.snapshots.count()).toBe(3);

    expect(await database.revisionCounters.count()).toBe(3);

    for (const original of records) {
      const migrated = await database.snapshots.get([
        original.deviceId,
        original.dashboardId,
      ]);

      expect(migrated.snapshot).toEqual(original.snapshot);
    }
  });

  it("does not reset metadata when reopening version 2", async () => {
    const original = makeLegacyRecord();

    await seedLegacyDatabase([original]);

    const database = await upgradeDatabase();

    const key = [original.deviceId, original.dashboardId];

    await database.snapshots.update(key, {
      revision: 8,
      attemptCount: 3,
      nextRetryAt: 9000,
      syncStatus: SYNC_STATUS.RETRY_WAIT,
    });

    await database.revisionCounters.update(key, { lastRevision: 8 });

    database.close();

    await database.open();

    expect(await database.snapshots.get(key)).toMatchObject({
      revision: 8,
      attemptCount: 3,
      nextRetryAt: 9000,
      syncStatus: SYNC_STATUS.RETRY_WAIT,
    });

    expect(await database.revisionCounters.get(key)).toMatchObject({
      lastRevision: 8,
    });
  });
});
