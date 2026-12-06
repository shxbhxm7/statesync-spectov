import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { test, expect } from "vitest";
const privateId = "00000000-0000-4000-8000-000000000001";
const demoId = "00000000-0000-4000-8000-000000000002";
test("workspace migration preserves existing data and enforces matching dashboard ownership", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      await readFile(new URL("../schema.sql", import.meta.url), "utf8"),
    );
    await db.exec(
      "INSERT INTO dashboards(title) VALUES ('Existing'); INSERT INTO state_snapshots(device_id,dashboard_id,state) VALUES ('old',1,'{}');",
    );
    await db.exec("BEGIN;");
    await db.exec(
      await readFile(
        new URL("../migrations/007_workspace_foundation.sql", import.meta.url),
        "utf8",
      ),
    );
    await db.exec("COMMIT;");
    for (const table of ["dashboards", "state_snapshots", "snapshot_history"]) {
      expect(
        (await db.query(`SELECT workspace_id FROM ${table}`)).rows,
      ).toEqual([{ workspace_id: privateId }]);
    }
    await db.query(
      "INSERT INTO workspaces(id,kind,expires_at) VALUES ($1,'demo',now()+interval '48 hours')",
      [demoId],
    );
    await db.query(
      "INSERT INTO dashboards(title,workspace_id) VALUES ('Demo',$1)",
      [demoId],
    );
    await expect(
      db.query(
        "INSERT INTO state_snapshots(device_id,dashboard_id,state,workspace_id) VALUES ('bad',1,'{}',$1)",
        [demoId],
      ),
    ).rejects.toMatchObject({ code: "23503" });
    await expect(
      db.query(
        "INSERT INTO snapshot_history(device_id,dashboard_id,state,revision,reason,workspace_id) VALUES ('bad',1,'{}',1,'preserved',$1)",
        [demoId],
      ),
    ).rejects.toMatchObject({ code: "23503" });
    await db.query(
      "INSERT INTO state_snapshots(device_id,dashboard_id,state,workspace_id) VALUES ('new',2,'{}',$1)",
      [demoId],
    );
    expect(
      (
        await db.query(
          "SELECT workspace_id FROM snapshot_history WHERE dashboard_id=2",
        )
      ).rows,
    ).toEqual([{ workspace_id: demoId }]);
    await db.query("DELETE FROM workspaces WHERE id=$1", [demoId]);
    for (const table of ["dashboards", "state_snapshots", "snapshot_history"]) {
      expect(
        (await db.query(`SELECT workspace_id FROM ${table}`)).rows,
      ).toEqual([{ workspace_id: privateId }]);
    }
  } finally {
    await db.close();
  }
}, 30_000);
