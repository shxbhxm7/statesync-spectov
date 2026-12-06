import {
  writeSnapshot,
  SNAPSHOT_WRITE_RESULT,
} from "./repositories/snapshotRepository.js";

import {
  LEGACY_SNAPSHOT_REVISION,
  isValidSnapshotRevision,
} from "./validation/snapshotRevision.js";

import { snapshotSchema } from "@statesync/shared/snapshotSchema.js";
import express from "express";
import cors from "cors";

const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const isId = (value) => /^\d+$/.test(String(value));

const cleanTitle = (value) => (typeof value === "string" ? value.trim() : "");

export const PRIVATE_WORKSPACE_ID = "00000000-0000-4000-8000-000000000001";

export function createApp(pool, { onSnapshotSaved = () => {}, resolveWorkspace = () => PRIVATE_WORKSPACE_ID } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  // Server health check
  app.get("/api/health", (req, res) => {
    res.json({ ok: true });
  });

  // Database health check
  app.get("/api/db-health", async (req, res) => {
    try {
      await pool.query("SELECT 1");

      res.json({
        ok: true,
        message: "Database connected successfully",
      });
    } catch (error) {
      console.error(error);

      res.status(503).json({
        ok: false,
        message: "Database connection failed",
      });
    }
  });

  // Identity comes from trusted server configuration, never request parameters.
  app.use("/api", wrap(async (req, res, next) => {
    const id = await resolveWorkspace(req);
    if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return res.status(401).json({ error: "Workspace access required" });
    const { rows } = await pool.query("SELECT id FROM workspaces WHERE id=$1 AND (expires_at IS NULL OR expires_at > NOW())", [id]);
    if (!rows.length) return res.status(401).json({ error: "Workspace access required" });
    req.workspaceId = id;
    next();
  }));

  // Get all dashboards
  app.get(
    "/api/dashboards",
    wrap(async (req, res) => {
      const { rows } = await pool.query(
        "SELECT * FROM dashboards WHERE workspace_id=$1 ORDER BY updated_at DESC",
        [req.workspaceId],
      );

      res.json(rows);
    }),
  );

  // Get a dashboard by ID
  app.get(
    "/api/dashboards/:id",
    wrap(async (req, res) => {
      if (!isId(req.params.id)) {
        return res.status(400).json({
          error: "id must be a number",
        });
      }

      const { rows } = await pool.query(
        "SELECT * FROM dashboards WHERE id = $1 AND workspace_id=$2",
        [req.params.id, req.workspaceId],
      );

      if (rows.length === 0) {
        return res.status(404).json({
          error: "not found",
        });
      }

      res.json(rows[0]);
    }),
  );

  // Create a dashboard
  app.post(
    "/api/dashboards",
    wrap(async (req, res) => {
      const title = cleanTitle(req.body?.title);

      if (!title || title.length > 120) {
        return res.status(400).json({
          error: "title is required (max 120 characters)",
        });
      }

      const { rows } = await pool.query(
        "INSERT INTO dashboards (title, workspace_id) VALUES ($1,$2) RETURNING *",
        [title, req.workspaceId],
      );

      res.status(201).json(rows[0]);
    }),
  );

  // Delete dashboard and dependent server snapshots atomically via foreign keys.
  app.delete("/api/dashboards/:id", wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!isId(req.params.id) || !Number.isInteger(id) || id < 1 || id > 2147483647) {
      return res.status(400).json({ error: "Invalid dashboard ID" });
    }
    await pool.query("DELETE FROM dashboards WHERE id = $1 AND workspace_id=$2", [id, req.workspaceId]);
    try { onSnapshotSaved(req.workspaceId); } catch (error) { console.warn("Snapshot notification failed:", error.message); }
    return res.json({ ok: true });
  }));

  // Update a dashboard with version checking
  app.put(
    "/api/dashboards/:id",
    wrap(async (req, res) => {
      if (!isId(req.params.id)) {
        return res.status(400).json({
          error: "id must be a number",
        });
      }

      const title = cleanTitle(req.body?.title);
      const { widgets, baseVersion } = req.body ?? {};

      if (
        !title ||
        title.length > 120 ||
        !Array.isArray(widgets) ||
        !Number.isInteger(baseVersion)
      ) {
        return res.status(400).json({
          error:
            "title, widgets (array) and baseVersion (integer) are required",
        });
      }

      const updated = await pool.query(
        `UPDATE dashboards
         SET title = $1,
             widgets = $2,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $3 AND version = $4 AND workspace_id=$5
         RETURNING *`,
        [title, JSON.stringify(widgets), req.params.id, baseVersion, req.workspaceId],
      );

      if (updated.rows.length === 1) {
        return res.json(updated.rows[0]);
      }

      const existing = await pool.query(
        "SELECT version FROM dashboards WHERE id = $1 AND workspace_id=$2",
        [req.params.id, req.workspaceId],
      );

      if (existing.rows.length === 0) {
        return res.status(404).json({
          error: "dashboard not found",
        });
      }

      res.status(409).json({
        error: "version conflict",
        currentVersion: existing.rows[0].version,
      });
    }),
  );

  // Save or update device state
  // Save or update device state
  app.put(
    "/api/state",
    wrap(async (req, res) => {
      const { deviceId, dashboardId = null, state, revision } = req.body ?? {};

      if (
        typeof deviceId !== "string" ||
        !deviceId.trim() ||
        typeof state !== "object" ||
        state === null ||
        Array.isArray(state)
      ) {
        return res.status(400).json({
          error: "deviceId and state are required",
        });
      }

      if (!Number.isInteger(dashboardId) || dashboardId < 1) {
        return res.status(400).json({
          error: "A valid dashboard ID is required",
        });
      }

      const hasRevision = revision !== undefined;

      if (hasRevision && !isValidSnapshotRevision(revision)) {
        return res.status(400).json({
          error: "Invalid snapshot revision",
          code: "INVALID_SNAPSHOT_REVISION",
        });
      }

      if (hasRevision || state.schemaVersion !== undefined) {
        const result = snapshotSchema.safeParse({
          schemaVersion: state.schemaVersion,
          snapshotId: state.snapshotId,
          deviceId,
          dashboardId,
          state,
        });

        if (!result.success) {
          return res.status(400).json({
            error: "Invalid state snapshot",
            details: result.error.issues,
          });
        }
      }

      const incomingRevision = hasRevision
        ? revision
        : LEGACY_SNAPSHOT_REVISION;

      const result = await writeSnapshot(pool, {
        deviceId,
        dashboardId,
        state,
        revision: incomingRevision,
        workspaceId: req.workspaceId,
      });

      if (result.outcome === SNAPSHOT_WRITE_RESULT.NOT_FOUND) return res.status(400).json({ error: "Referenced dashboard does not exist" });

      if (result.outcome === SNAPSHOT_WRITE_RESULT.CONFLICT) {
        return res.status(409).json({
          error: "Snapshot revision conflict",
          code: "SNAPSHOT_REVISION_CONFLICT",
          incomingRevision,
          currentRevision: result.snapshot?.revision ?? null,
          currentSnapshotId: result.snapshot?.state.snapshotId ?? null,
        });
      }

      try { onSnapshotSaved(req.workspaceId); } catch (error) { console.warn("Snapshot notification failed:", error.message); }
      return res.json(result.snapshot);
    }),
  );

  // Retrieve latest saved state
  app.get(
    "/api/state/latest",
    wrap(async (req, res) => {
      const { rows } = await pool.query(
        `SELECT * FROM state_snapshots WHERE workspace_id=$1
         ORDER BY updated_at DESC
         LIMIT 1`,
        [req.workspaceId],
      );

      res.json(rows[0] ?? null);
    }),
  );

  // Retrieve devices with saved application state
  app.get(
    "/api/devices",
    wrap(async (req, res) => {
      const { rows } = await pool.query(`
      SELECT *
      FROM (
        SELECT DISTINCT ON (device_id)
          device_id,
          dashboard_id,
          state->>'deviceName' AS device_name,
          updated_at
        FROM state_snapshots WHERE workspace_id=$1
        ORDER BY device_id, updated_at DESC, id DESC
      ) AS devices
      ORDER BY updated_at DESC
    `, [req.workspaceId]);

      res.json(rows);
    }),
  );

  app.get(
    "/api/state/sessions",
    wrap(async (req, res) => {
      const { rows } = await pool.query(`
      SELECT
        s.id,
        s.device_id,
        s.dashboard_id,
        s.state,
        s.revision,
        s.updated_at,
        d.title AS saved_title,
        d.version AS dashboard_version
      FROM state_snapshots s
      INNER JOIN dashboards d
        ON d.id = s.dashboard_id AND d.workspace_id=s.workspace_id
      WHERE s.workspace_id=$1
      ORDER BY s.updated_at DESC
    `, [req.workspaceId]);

      res.json(rows);
    }),
  );

  // Durable recovery history, including explicitly preserved local branches.
  app.get("/api/state/history", wrap(async (req, res) => {
    const before = req.query.before ?? "9223372036854775807";
    if (typeof before !== "string" || !/^\d{1,19}$/.test(before) || BigInt(before) > 9223372036854775807n) {
      return res.status(400).json({ error: "Invalid history cursor" });
    }
    const { rows } = await pool.query(`SELECT h.id::text AS id, h.device_id, h.dashboard_id, h.state, h.revision, h.reason, h.recorded_at, d.version AS dashboard_version
      FROM snapshot_history h JOIN dashboards d ON d.id=h.dashboard_id AND d.workspace_id=h.workspace_id
      WHERE h.workspace_id=$2 AND h.id < $1::bigint ORDER BY h.id DESC LIMIT 50`, [before, req.workspaceId]);
    res.json(rows.map(row => ({ ...row, id: String(row.id) })));
  }));

  app.post("/api/state/history", wrap(async (req, res) => {
    const { deviceId, dashboardId, state, revision } = req.body ?? {};
    const parsed = snapshotSchema.safeParse({ deviceId, dashboardId, state,
      schemaVersion: state?.schemaVersion, snapshotId: state?.snapshotId });
    if (!parsed.success || !isValidSnapshotRevision(revision)) {
      return res.status(400).json({ error: "Invalid recovery snapshot" });
    }
    await pool.query(`INSERT INTO snapshot_history(device_id,dashboard_id,state,revision,reason,workspace_id)
      VALUES ($1,$2,$3::jsonb,$4,'preserved',$5)`, [deviceId,dashboardId,JSON.stringify(state),revision,req.workspaceId]);
    res.status(201).json({ preserved: true });
  }));

  // Global error handler
  app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
      return res.status(400).json({
        error: "Request body is not valid JSON",
      });
    }

    if (err.code === "P0001") return res.status(429).json({ error: "Demo resource limit reached" });

    if (err.code === "23503") {
      return res.status(400).json({
        error: "Referenced dashboard does not exist",
      });
    }

    console.error(err);

    res.status(500).json({
      error: "Internal server error",
    });
  });

  return app;
}
