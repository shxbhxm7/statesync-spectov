import { test } from "vitest";
import assert from "node:assert/strict";
import { performWorkspaceLogout } from "./workspaceLogout.js";

test("cancelling leaves the workspace and local state untouched", async () => {
  const result = await performWorkspaceLogout({
    confirm: () => false,
    prepare: () => assert.fail("unexpected preparation"),
    leave: () => assert.fail("unexpected logout"),
  });
  assert.equal(result, false);
});

test("waits for local persistence before logout", async () => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const calls = [];
  const result = performWorkspaceLogout({
    confirm: () => true,
    prepare: async () => { await pending; calls.push("captured"); },
    leave: async () => { calls.push("logged out"); },
  });
  assert.deepEqual(calls, []);
  release();
  assert.equal(await result, true);
  assert.deepEqual(calls, ["captured", "logged out"]);
});

test("does not log out if persistence fails", async () => {
  await assert.rejects(performWorkspaceLogout({
    confirm: () => true,
    prepare: async () => { throw new Error("Local write failed"); },
    leave: () => assert.fail("unexpected logout"),
  }), /Local write failed/);
});

test("does not log out if a dashboard operation is busy", async () => {
  await assert.rejects(performWorkspaceLogout({
    confirm: () => true,
    prepare: () => { throw new Error("Dashboard busy"); },
    leave: () => assert.fail("unexpected logout"),
  }), /Dashboard busy/);
});

test("supports logout outside the editor", async () => {
  let calls = 0;
  assert.equal(await performWorkspaceLogout({
    confirm: () => true,
    leave: async () => { calls++; },
  }), true);
  assert.equal(calls, 1);
});

test("propagates logout failures for the UI to display", async () => {
  await assert.rejects(performWorkspaceLogout({
    confirm: () => true,
    leave: async () => { throw new Error("Network failure"); },
  }), /Network failure/);
});
