import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";

import { readFileSync } from "node:fs";
import request from "supertest";
import { PGlite } from "@electric-sql/pglite";
import { createApp } from "./app.js";

// Create an isolated PostgreSQL database for testing
const db = new PGlite();

const pool = {
  query: async (text, params) => {
    const result = await db.query(text, params);

    return {
      rows: result.rows,
      rowCount: result.affectedRows ?? result.rows.length,
    };
  },
};

const app = createApp(pool);

// Initialize the database schema
beforeAll(async () => {
  await db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  await db.exec(readFileSync(new URL("./migrations/007_workspace_foundation.sql", import.meta.url), "utf8"));
}, 30000);

// Reset database before each test
beforeEach(async () => {
  await db.exec(
    "TRUNCATE dashboards, state_snapshots RESTART IDENTITY CASCADE",
  );
});

// Close the database after testing
afterAll(async () => {
  await db.close();
});

// Helper function for creating dashboards
async function makeDashboard(title = "Sales") {
  const res = await request(app).post("/api/dashboards").send({ title });

  expect(res.status).toBe(201);

  return res.body;
}

// Health check tests
describe("Health endpoints", () => {
  it("returns server health status", async () => {
    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it("verifies database connectivity", async () => {
    const res = await request(app).get("/api/db-health");

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
});

// Dashboard tests
describe("Dashboard API", () => {
  it("creates a dashboard with default values", async () => {
    const res = await request(app)
      .post("/api/dashboards")
      .send({ title: "  Q4 Sales  " });

    expect(res.status).toBe(201);

    expect(res.body).toMatchObject({
      id: 1,
      title: "Q4 Sales",
      version: 1,
      widgets: [],
    });
  });

  it.each([
    {},
    { title: "" },
    { title: "   " },
    { title: 42 },
    { title: "x".repeat(121) },
  ])("rejects invalid dashboard title %j", async (body) => {
    const res = await request(app).post("/api/dashboards").send(body);

    expect(res.status).toBe(400);
  });

  it("rejects malformed JSON", async () => {
    const res = await request(app)
      .post("/api/dashboards")
      .set("Content-Type", "application/json")
      .send("'{title:Q4}'");

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not valid JSON/);
  });

  it("lists dashboards", async () => {
    await makeDashboard("First");
    await makeDashboard("Second");

    const res = await request(app).get("/api/dashboards");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    expect(res.body.map((d) => d.title)).toContain("First");

    expect(res.body.map((d) => d.title)).toContain("Second");
  });

  it("retrieves a dashboard by ID", async () => {
    const dashboard = await makeDashboard();

    const res = await request(app).get(`/api/dashboards/${dashboard.id}`);

    expect(res.status).toBe(200);
    expect(res.body.title).toBe("Sales");
  });

  it("returns 404 for a missing dashboard", async () => {
    const res = await request(app).get("/api/dashboards/999");

    expect(res.status).toBe(404);
  });

  it("rejects a non-numeric dashboard ID", async () => {
    const res = await request(app).get("/api/dashboards/abc");

    expect(res.status).toBe(400);
  });
});

// Version control tests
describe("Dashboard version control", () => {
  const widgets = [
    {
      id: "w1",
      type: "bar",
      title: "Revenue",
    },
  ];

  it("updates dashboard and increments version", async () => {
    const dashboard = await makeDashboard();

    const res = await request(app).put(`/api/dashboards/${dashboard.id}`).send({
      title: "Renamed",
      widgets,
      baseVersion: 1,
    });

    expect(res.status).toBe(200);

    expect(res.body).toMatchObject({
      title: "Renamed",
      version: 2,
      widgets,
    });

    const saved = await request(app).get(`/api/dashboards/${dashboard.id}`);

    expect(saved.body.widgets).toEqual(widgets);
  });

  it("rejects stale versions without overwriting data", async () => {
    const dashboard = await makeDashboard();

    await request(app).put(`/api/dashboards/${dashboard.id}`).send({
      title: "Device A",
      widgets,
      baseVersion: 1,
    });

    const stale = await request(app)
      .put(`/api/dashboards/${dashboard.id}`)
      .send({
        title: "Device B",
        widgets: [],
        baseVersion: 1,
      });

    expect(stale.status).toBe(409);
    expect(stale.body.currentVersion).toBe(2);

    const saved = await request(app).get(`/api/dashboards/${dashboard.id}`);

    expect(saved.body).toMatchObject({
      title: "Device A",
      version: 2,
    });
  });

  it("returns 404 when updating a missing dashboard", async () => {
    const res = await request(app).put("/api/dashboards/999").send({
      title: "Sales",
      widgets,
      baseVersion: 1,
    });

    expect(res.status).toBe(404);
  });

  it.each([
    { widgets: [], baseVersion: 1 },
    { title: "A", baseVersion: 1 },
    { title: "A", widgets: "invalid", baseVersion: 1 },
    { title: "A", widgets: [] },
    { title: "A", widgets: [], baseVersion: "1" },
  ])("rejects invalid update body %j", async (body) => {
    const dashboard = await makeDashboard();

    const res = await request(app)
      .put(`/api/dashboards/${dashboard.id}`)
      .send(body);

    expect(res.status).toBe(400);
  });
});

// Reusable snapshot request helper
function saveSnapshot(dashboardId, state, deviceId = "laptop") {
  return request(app).put("/api/state").send({
    deviceId,
    dashboardId,
    state,
  });
}

// Reusable versioned snapshot fixture
function makeVersionedState(dashboardId) {
  return {
    schemaVersion: 1,
    snapshotId: "550e8400-e29b-41d4-a716-446655440000",
    deviceName: "Laptop A",
    capturedAt: new Date().toISOString(),

    navigation: {
      route: `/editor/${dashboardId}`,
    },

    workflow: {
      step: 2,
    },

    document: {
      title: "Unsaved Sales Dashboard",
      widgets: [
        {
          id: "w1",
          type: "bar",
          title: "Revenue",
        },
      ],
      baseVersion: 1,
      unsavedChanges: 2,
    },

    ui: {
      selectedWidgetId: "w1",
      scrollPosition: 350,
    },

    temporary: {
      calculations: {},
      unfinishedActions: {},
    },
  };
}

// State persistence tests
describe("State persistence", () => {
  const state = {
    step: 2,
    selectedWidgetId: "w1",
    title: "Q4 Sales",
  };

  it("returns null when no snapshot exists", async () => {
    const res = await request(app).get("/api/state/latest");

    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it("saves and retrieves application state", async () => {
    const dashboard = await makeDashboard();

    const saved = await saveSnapshot(dashboard.id, state);

    expect(saved.status).toBe(200);

    const latest = await request(app).get("/api/state/latest");

    expect(latest.status).toBe(200);

    expect(latest.body).toMatchObject({
      device_id: "laptop",
      dashboard_id: dashboard.id,
      state,
    });
  });

  it("maintains one snapshot per device and dashboard", async () => {
    const dashboard = await makeDashboard();

    const first = await saveSnapshot(dashboard.id, state);

    const updated = await saveSnapshot(dashboard.id, { step: 3 });

    const tablet = await saveSnapshot(dashboard.id, { step: 0 }, "tablet");

    expect(first.status).toBe(200);
    expect(updated.status).toBe(200);
    expect(tablet.status).toBe(200);

    const { rows } = await db.query(
      "SELECT COUNT(*)::int AS n FROM state_snapshots",
    );

    expect(rows[0].n).toBe(2);

    const laptop = await db.query(
      `SELECT state
       FROM state_snapshots
       WHERE device_id = $1 AND dashboard_id = $2`,
      ["laptop", dashboard.id],
    );

    expect(laptop.rows[0].state).toEqual({
      step: 3,
    });
  });

  it("preserves multiple dashboard sessions on one device", async () => {
    const first = await makeDashboard("Sales");
    const second = await makeDashboard("Website Traffic");

    const firstSnapshot = await saveSnapshot(first.id, { step: 1 });

    const secondSnapshot = await saveSnapshot(second.id, { step: 2 });

    expect(firstSnapshot.status).toBe(200);
    expect(secondSnapshot.status).toBe(200);

    const { rows } = await db.query(
      `SELECT dashboard_id, state
       FROM state_snapshots
       WHERE device_id = $1
       ORDER BY dashboard_id`,
      ["laptop"],
    );

    expect(rows).toHaveLength(2);

    expect(rows).toEqual([
      {
        dashboard_id: first.id,
        state: { step: 1 },
      },
      {
        dashboard_id: second.id,
        state: { step: 2 },
      },
    ]);
  });

  it("updates one session without modifying another", async () => {
    const first = await makeDashboard("Sales");
    const second = await makeDashboard("Traffic");

    expect((await saveSnapshot(first.id, { step: 1 })).status).toBe(200);

    expect((await saveSnapshot(second.id, { step: 2 })).status).toBe(200);

    expect((await saveSnapshot(first.id, { step: 3 })).status).toBe(200);

    const { rows } = await db.query(
      `SELECT dashboard_id, state
       FROM state_snapshots
       WHERE device_id = $1
       ORDER BY dashboard_id`,
      ["laptop"],
    );

    expect(rows).toEqual([
      {
        dashboard_id: first.id,
        state: { step: 3 },
      },
      {
        dashboard_id: second.id,
        state: { step: 2 },
      },
    ]);
  });

  it.each([null, undefined, 0, -1, 1.5, "one", "1"])(
    "rejects invalid dashboard ID %j",
    async (dashboardId) => {
      const res = await saveSnapshot(dashboardId, state);

      expect(res.status).toBe(400);
    },
  );

  it.each([
    { state },
    { deviceId: "x" },
    { deviceId: "", state, dashboardId: 1 },
    { deviceId: "x", state: null, dashboardId: 1 },
  ])("rejects invalid snapshot body %j", async (body) => {
    const res = await request(app).put("/api/state").send(body);

    expect(res.status).toBe(400);
  });

  it("rejects a nonexistent dashboard reference", async () => {
    const res = await saveSnapshot(999, state);

    expect(res.status).toBe(400);
  });

  it("accepts a valid versioned snapshot", async () => {
    const dashboard = await makeDashboard();

    const snapshot = makeVersionedState(dashboard.id);

    const res = await saveSnapshot(dashboard.id, snapshot);

    expect(res.status).toBe(200);

    expect(res.body).toMatchObject({
      device_id: "laptop",
      dashboard_id: dashboard.id,
      state: snapshot,
    });
  });

  it.each([
    [
      "unsupported schema version",
      (snapshot) => {
        snapshot.schemaVersion = 999;
      },
    ],
    [
      "invalid snapshot identity",
      (snapshot) => {
        snapshot.snapshotId = "invalid-id";
      },
    ],
    [
      "invalid workflow stage",
      (snapshot) => {
        snapshot.workflow.step = 10;
      },
    ],
    [
      "negative scroll position",
      (snapshot) => {
        snapshot.ui.scrollPosition = -100;
      },
    ],
    [
      "nonexistent selected widget",
      (snapshot) => {
        snapshot.ui.selectedWidgetId = "missing-widget";
      },
    ],
    [
      "mismatched navigation route",
      (snapshot) => {
        snapshot.navigation.route = "/editor/999";
      },
    ],
    [
      "invalid base version",
      (snapshot) => {
        snapshot.document.baseVersion = 0;
      },
    ],
    [
      "negative unsaved changes",
      (snapshot) => {
        snapshot.document.unsavedChanges = -1;
      },
    ],
  ])("rejects versioned snapshot with %s", async (_, mutate) => {
    const dashboard = await makeDashboard();

    const snapshot = makeVersionedState(dashboard.id);

    mutate(snapshot);

    const res = await saveSnapshot(dashboard.id, snapshot);

    expect(res.status).toBe(400);

    expect(res.body.error).toBe("Invalid state snapshot");
  });

  it("preserves captured work without modifying saved dashboard", async () => {
    const dashboard = await makeDashboard("Original Sales");

    const snapshot = makeVersionedState(dashboard.id);

    const captured = await saveSnapshot(dashboard.id, snapshot);

    expect(captured.status).toBe(200);

    const saved = await request(app).get(`/api/dashboards/${dashboard.id}`);

    expect(saved.status).toBe(200);

    expect(saved.body).toMatchObject({
      title: "Original Sales",
      widgets: [],
      version: 1,
    });

    const latest = await request(app).get("/api/state/latest");

    expect(latest.body.state.document).toEqual(snapshot.document);
  });
});

// Dashboard session API tests
describe("Session API", () => {
  it("returns an empty array when no sessions exist", async () => {
    const res = await request(app).get("/api/state/sessions");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns all dashboard sessions", async () => {
    const first = await makeDashboard("Sales");
    const second = await makeDashboard("Traffic");

    expect((await saveSnapshot(first.id, { step: 1 })).status).toBe(200);

    expect((await saveSnapshot(second.id, { step: 2 })).status).toBe(200);

    const res = await request(app).get("/api/state/sessions");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    expect(res.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          device_id: "laptop",
          dashboard_id: first.id,
          saved_title: "Sales",
          dashboard_version: 1,
          state: { step: 1 },
        }),

        expect.objectContaining({
          device_id: "laptop",
          dashboard_id: second.id,
          saved_title: "Traffic",
          dashboard_version: 1,
          state: { step: 2 },
        }),
      ]),
    );
  });
});

// Device API tests
describe("Device API", () => {
  it("returns devices with saved snapshots", async () => {
    const dashboard = await makeDashboard();

    const saved = await saveSnapshot(dashboard.id, {
      deviceName: "Laptop A",
      step: 2,
    });

    expect(saved.status).toBe(200);

    const res = await request(app).get("/api/devices");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);

    expect(res.body[0]).toMatchObject({
      device_id: "laptop",
      device_name: "Laptop A",
      dashboard_id: dashboard.id,
    });
  });

  it("returns an empty array without snapshots", async () => {
    const res = await request(app).get("/api/devices");

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("does not duplicate devices with multiple sessions", async () => {
    const first = await makeDashboard("Sales");
    const second = await makeDashboard("Traffic");

    const state = {
      deviceName: "Laptop A",
      step: 2,
    };

    expect((await saveSnapshot(first.id, state)).status).toBe(200);

    expect((await saveSnapshot(second.id, state)).status).toBe(200);

    const res = await request(app).get("/api/devices");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);

    expect(res.body[0]).toMatchObject({
      device_id: "laptop",
      device_name: "Laptop A",
    });
  });

  it("returns separate entries for different devices", async () => {
    const dashboard = await makeDashboard();

    expect(
      (
        await saveSnapshot(
          dashboard.id,
          { deviceName: "Laptop A", step: 2 },
          "laptop",
        )
      ).status,
    ).toBe(200);

    expect(
      (
        await saveSnapshot(
          dashboard.id,
          { deviceName: "Tablet B", step: 1 },
          "tablet",
        )
      ).status,
    ).toBe(200);

    const res = await request(app).get("/api/devices");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    expect(res.body.map((device) => device.device_id)).toEqual(
      expect.arrayContaining(["laptop", "tablet"]),
    );
  });
});

// Snapshot revision protection tests
describe("Snapshot revision protection", () => {
  function makeRequest(dashboardId, revision, overrides = {}) {
    return {
      deviceId: "revision-test-device",
      dashboardId,
      revision,
      state: {
        ...makeVersionedState(dashboardId),
        snapshotId: randomUUID(),
      },
      ...overrides,
    };
  }

  function submitSnapshot(body) {
    return request(app).put("/api/state").send(body);
  }

  async function getLatestSnapshot() {
    const res = await request(app).get("/api/state/latest");

    expect(res.status).toBe(200);

    return res.body;
  }

  // Revision ordering

  it("inserts a snapshot with its revision", async () => {
    const dashboard = await makeDashboard();
    const body = makeRequest(dashboard.id, 1);

    const res = await submitSnapshot(body);

    expect(res.status).toBe(200);
    expect(res.body.revision).toBe(1);
    expect(res.body.state).toEqual(body.state);
  });

  it("accepts a newer revision", async () => {
    const dashboard = await makeDashboard();

    const first = makeRequest(dashboard.id, 1);
    const second = makeRequest(dashboard.id, 2);

    expect((await submitSnapshot(first)).status).toBe(200);

    const res = await submitSnapshot(second);

    expect(res.status).toBe(200);
    expect(res.body.revision).toBe(2);
    expect(res.body.state).toEqual(second.state);
  });

  it("rejects stale revisions without overwriting newer state", async () => {
    const dashboard = await makeDashboard();

    const newer = makeRequest(dashboard.id, 12);
    const older = makeRequest(dashboard.id, 11);

    const saved = await submitSnapshot(newer);

    expect(saved.status).toBe(200);

    const rejected = await submitSnapshot(older);

    expect(rejected.status).toBe(409);

    expect(rejected.body).toMatchObject({
      code: "SNAPSHOT_REVISION_CONFLICT",
      incomingRevision: 11,
      currentRevision: 12,
      currentSnapshotId: newer.state.snapshotId,
    });

    const latest = await getLatestSnapshot();

    expect(latest.revision).toBe(12);
    expect(latest.state).toEqual(newer.state);
    expect(latest.updated_at).toBe(saved.body.updated_at);
  });

  // Idempotency

  it("accepts an identical retry without rewriting the snapshot", async () => {
    const dashboard = await makeDashboard();
    const body = makeRequest(dashboard.id, 5);

    const first = await submitSnapshot(body);

    expect(first.status).toBe(200);

    const retry = await submitSnapshot(body);

    expect(retry.status).toBe(200);
    expect(retry.body).toEqual(first.body);
  });

  it("rejects different snapshots using the same revision", async () => {
    const dashboard = await makeDashboard();

    const first = makeRequest(dashboard.id, 5);
    const second = makeRequest(dashboard.id, 5);

    expect((await submitSnapshot(first)).status).toBe(200);

    const res = await submitSnapshot(second);

    expect(res.status).toBe(409);

    const latest = await getLatestSnapshot();

    expect(latest.state).toEqual(first.state);
  });

  it("rejects a modified payload using the same snapshot ID", async () => {
    const dashboard = await makeDashboard();
    const body = makeRequest(dashboard.id, 5);

    expect((await submitSnapshot(body)).status).toBe(200);

    const modified = {
      ...body,
      state: {
        ...body.state,
        ui: {
          ...body.state.ui,
          scrollPosition: 999,
        },
      },
    };

    const res = await submitSnapshot(modified);

    expect(res.status).toBe(409);

    const latest = await getLatestSnapshot();

    expect(latest.state).toEqual(body.state);
  });

  // Input validation

  it.each([0, -1, 1.5, "2", null, true, 2_147_483_648])(
    "rejects invalid revision %j",
    async (revision) => {
      const dashboard = await makeDashboard();

      const res = await submitSnapshot(makeRequest(dashboard.id, revision));

      expect(res.status).toBe(400);

      expect(res.body.code).toBe("INVALID_SNAPSHOT_REVISION");
    },
  );

  it("requires a valid snapshot for revisioned requests", async () => {
    const dashboard = await makeDashboard();

    const res = await submitSnapshot(
      makeRequest(dashboard.id, 1, {
        state: { step: 2 },
      }),
    );

    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid state snapshot");
  });

  // Backward compatibility

  it("supports legacy requests without revisions", async () => {
    const dashboard = await makeDashboard();

    const body = {
      deviceId: "legacy-device",
      dashboardId: dashboard.id,
      state: { step: 1 },
    };

    const first = await submitSnapshot(body);

    expect(first.status).toBe(200);
    expect(first.body.revision).toBe(0);

    const second = await submitSnapshot({
      ...body,
      state: { step: 2 },
    });

    expect(second.status).toBe(200);
    expect(second.body.revision).toBe(0);
    expect(second.body.state.step).toBe(2);
  });

  it("upgrades a legacy snapshot to revision 1", async () => {
    const dashboard = await makeDashboard();
    const body = makeRequest(dashboard.id, 1);

    const legacy = await submitSnapshot({
      deviceId: body.deviceId,
      dashboardId: body.dashboardId,
      state: { step: 1 },
    });

    expect(legacy.status).toBe(200);
    expect(legacy.body.revision).toBe(0);

    const upgraded = await submitSnapshot(body);

    expect(upgraded.status).toBe(200);
    expect(upgraded.body.revision).toBe(1);
  });

  it("prevents legacy requests from overwriting revisioned snapshots", async () => {
    const dashboard = await makeDashboard();
    const body = makeRequest(dashboard.id, 3);

    expect((await submitSnapshot(body)).status).toBe(200);

    const legacy = await submitSnapshot({
      deviceId: body.deviceId,
      dashboardId: body.dashboardId,
      state: { step: 1 },
    });

    expect(legacy.status).toBe(409);
    expect(legacy.body.currentRevision).toBe(3);

    const latest = await getLatestSnapshot();

    expect(latest.state).toEqual(body.state);
  });

  // Session isolation

  it("maintains independent revisions for different dashboards", async () => {
    const first = await makeDashboard("Sales");
    const second = await makeDashboard("Traffic");

    expect((await submitSnapshot(makeRequest(first.id, 20))).status).toBe(200);

    expect((await submitSnapshot(makeRequest(second.id, 1))).status).toBe(200);

    const res = await request(app).get("/api/state/sessions");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    expect(res.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          dashboard_id: first.id,
          revision: 20,
        }),
        expect.objectContaining({
          dashboard_id: second.id,
          revision: 1,
        }),
      ]),
    );
  });

  it("maintains independent revisions for different devices", async () => {
    const dashboard = await makeDashboard();

    const laptop = makeRequest(dashboard.id, 20, {
      deviceId: "laptop",
    });

    const tablet = makeRequest(dashboard.id, 1, {
      deviceId: "tablet",
    });

    expect((await submitSnapshot(laptop)).status).toBe(200);

    expect((await submitSnapshot(tablet)).status).toBe(200);

    const res = await request(app).get("/api/state/sessions");

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);

    expect(res.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          device_id: "laptop",
          revision: 20,
        }),
        expect.objectContaining({
          device_id: "tablet",
          revision: 1,
        }),
      ]),
    );
  });

  // Overlapping synchronization requests

  it("retains the highest revision during overlapping submissions", async () => {
    const dashboard = await makeDashboard();

    const submissions = [8, 3, 12, 1, 9, 5].map((revision) =>
      makeRequest(dashboard.id, revision),
    );

    const responses = await Promise.all(submissions.map(submitSnapshot));

    for (const res of responses) {
      expect([200, 409]).toContain(res.status);
    }

    const highestIndex = submissions.findIndex(
      (submission) => submission.revision === 12,
    );

    expect(responses[highestIndex].status).toBe(200);

    const latest = await getLatestSnapshot();

    expect(latest.revision).toBe(12);
    expect(latest.state).toEqual(submissions[highestIndex].state);
  });
});


describe("Dashboard deletion", () => {
  it("removes dashboard, snapshots and history; repeated deletion is safe", async () => {
    const dashboard = await makeDashboard("Delete me");
    await db.query("INSERT INTO state_snapshots(device_id,dashboard_id,state,revision) VALUES ($1,$2,$3,1)", ["delete-test", dashboard.id, JSON.stringify({})]);
    expect((await request(app).delete(`/api/dashboards/${dashboard.id}`)).status).toBe(200);
    expect((await request(app).get(`/api/dashboards/${dashboard.id}`)).status).toBe(404);
    expect((await db.query("SELECT * FROM state_snapshots WHERE dashboard_id=$1", [dashboard.id])).rows).toHaveLength(0);
    expect((await db.query("SELECT * FROM snapshot_history WHERE dashboard_id=$1", [dashboard.id])).rows).toHaveLength(0);
    expect((await request(app).delete(`/api/dashboards/${dashboard.id}`)).status).toBe(200);
  });
  it("rejects invalid IDs", async () => {
    expect((await request(app).delete("/api/dashboards/abc")).status).toBe(400);
  });
});

it("isolates workspace API reads and writes, including forged workspace input", async () => {
  const demoId = randomUUID();
  await db.query("INSERT INTO workspaces(id,kind,expires_at) VALUES ($1,'demo',now()+interval '1 hour')", [demoId]);
  const demo = request(createApp(pool, { resolveWorkspace: () => demoId }));
  const privateDashboard = await makeDashboard("Private");
  const created = await demo.post('/api/dashboards').send({title:'Demo', workspaceId:privateDashboard.workspace_id});
  expect(created.status).toBe(201);
  const id = created.body.id;
  expect(created.body.workspace_id).toBe(demoId);
  expect((await demo.get('/api/dashboards')).body.map(d => d.id)).toEqual([id]);
  expect((await request(app).get('/api/dashboards')).body.map(d => d.id)).toEqual([privateDashboard.id]);
  expect((await demo.get(`/api/dashboards/${privateDashboard.id}`)).status).toBe(404);
  expect((await demo.put(`/api/dashboards/${privateDashboard.id}`).send({title:'Attack',widgets:[],baseVersion:1})).status).toBe(404);
  expect((await demo.delete(`/api/dashboards/${privateDashboard.id}`)).status).toBe(200);
  expect((await request(app).get(`/api/dashboards/${privateDashboard.id}`)).body.title).toBe('Private');
  const snapshot = dashboardId => ({deviceId:'same-device',dashboardId,state:makeVersionedState(dashboardId),revision:1});
  expect((await request(app).put('/api/state').send(snapshot(privateDashboard.id))).status).toBe(200);
  expect((await demo.put('/api/state').send({...snapshot(privateDashboard.id),revision:2})).status).toBe(400);
  expect((await demo.post('/api/state/history').send(snapshot(privateDashboard.id))).status).toBe(400);
  expect((await demo.put('/api/state').send(snapshot(id))).status).toBe(200);
  expect((await demo.post('/api/state/history').send(snapshot(id))).status).toBe(201);
  expect((await demo.get('/api/state/latest')).body.dashboard_id).toBe(id);
  expect((await request(app).get('/api/state/latest')).body.revision).toBe(1);
  for (const path of ['/api/state/sessions','/api/devices','/api/state/history']) {
    const result = await demo.get(path);
    expect(result.status).toBe(200);
    expect(result.body.length).toBeGreaterThan(0);
    expect(result.body.every(row => row.dashboard_id === id)).toBe(true);
  }
  const denied = request(createApp(pool, {resolveWorkspace: () => null}));
  expect((await denied.get('/api/dashboards')).status).toBe(401);
  await db.query('DELETE FROM workspaces WHERE id=$1',[demoId]);
  expect((await demo.get('/api/dashboards')).status).toBe(401);
}, 30000);
