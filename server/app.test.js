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

  it("saves and restores application state", async () => {
    const dashboard = await makeDashboard();

    const saved = await request(app).put("/api/state").send({
      deviceId: "laptop",
      dashboardId: dashboard.id,
      state,
    });

    expect(saved.status).toBe(200);

    const latest = await request(app).get("/api/state/latest");

    expect(latest.body).toMatchObject({
      device_id: "laptop",
      dashboard_id: dashboard.id,
      state,
    });
  });

  it("maintains one snapshot per device", async () => {
    const dashboard = await makeDashboard();

    await request(app).put("/api/state").send({
      deviceId: "laptop",
      dashboardId: dashboard.id,
      state,
    });

    await request(app)
      .put("/api/state")
      .send({
        deviceId: "laptop",
        dashboardId: dashboard.id,
        state: { step: 3 },
      });

    await request(app)
      .put("/api/state")
      .send({
        deviceId: "tablet",
        dashboardId: dashboard.id,
        state: { step: 0 },
      });

    const count = await db.query(
      "SELECT COUNT(*)::int AS n FROM state_snapshots",
    );

    expect(count.rows[0].n).toBe(2);

    const laptop = await db.query(
      "SELECT state FROM state_snapshots WHERE device_id = $1",
      ["laptop"],
    );

    expect(laptop.rows[0].state).toEqual({ step: 3 });
  });

  it("accepts a null dashboard ID", async () => {
    const res = await request(app).put("/api/state").send({
      deviceId: "laptop",
      dashboardId: null,
      state,
    });

    expect(res.status).toBe(200);
  });

  it.each([
    { state },
    { deviceId: "x" },
    { deviceId: "x", state, dashboardId: "one" },
  ])("rejects invalid snapshot body %j", async (body) => {
    const res = await request(app).put("/api/state").send(body);

    expect(res.status).toBe(400);
  });

  it("rejects a nonexistent dashboard reference", async () => {
    const res = await request(app).put("/api/state").send({
      deviceId: "laptop",
      dashboardId: 999,
      state,
    });

    expect(res.status).toBe(400);
  });
});

describe("Device API", () => {
  it("returns devices with saved snapshots", async () => {
    const dashboard = await makeDashboard();

    await request(app)
      .put("/api/state")
      .send({
        deviceId: "laptop",
        dashboardId: dashboard.id,
        state: {
          deviceName: "Laptop A",
          step: 2,
        },
      });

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
});
