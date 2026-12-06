import { workspace } from "../state/workspaceScope.js";
import Dexie from "dexie";

import { upgradeToVersion2 } from "./migrations/upgradeToVersion2.js";

export const DATABASE_NAME = "StateSyncDB";

export const VERSION_1_SCHEMA = Object.freeze({
  snapshots:
    "[deviceId+dashboardId], deviceId, dashboardId, syncStatus, updatedAt",
});

export const VERSION_2_SCHEMA = Object.freeze({
  snapshots: [VERSION_1_SCHEMA.snapshots, "[syncStatus+nextRetryAt]"].join(
    ", ",
  ),

  revisionCounters: "[deviceId+dashboardId]",
});

export function createDatabase(name = DATABASE_NAME) {
  const database = new Dexie(name);

  database.version(1).stores(VERSION_1_SCHEMA);

  database.version(2).stores(VERSION_2_SCHEMA).upgrade(upgradeToVersion2);

  return database;
}

export const db = createDatabase(workspace.key(DATABASE_NAME));
