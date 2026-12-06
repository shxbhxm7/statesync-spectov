import { getDashboard, preserveState, updateDashboard } from "../api.js";
import { initialState } from "../state/StateEngine.js";
import { createSnapshot, toStateRequest } from "../state/snapshot.js";

export function isDashboardConflict(error) {
  return error?.status === 409;
}

export async function resolveDashboardConflict(local, reviewed, choice) {
  if (choice !== "local" && choice !== "server") throw new Error("Choose a version explicitly.");
  const latest = await getDashboard(local.dashboardId);
  if (latest.version !== reviewed.version) {
    throw Object.assign(new Error("The server changed again. Review the latest version."), { status: 409 });
  }
  const serverState = { ...initialState, dashboardId: latest.id, title: latest.title,
    widgets: latest.widgets || [], baseVersion: latest.version };
  // Standalone history entries: revision is an archive label, not a live queue revision.
  for (const version of [local, serverState]) {
    await preserveState(toStateRequest(createSnapshot(version), version.baseVersion));
  }
  if (choice === "server") {
    const current = await getDashboard(local.dashboardId);
    if (current.version !== reviewed.version) throw Object.assign(new Error("The server changed again."), { status: 409 });
    return { type: "LOAD_DASHBOARD", payload: current };
  }
  const saved = await updateDashboard(local.dashboardId, {
    title: local.title, widgets: local.widgets, baseVersion: reviewed.version,
  });
  return { type: "MARK_SAVED", payload: { version: saved.version } };
}
