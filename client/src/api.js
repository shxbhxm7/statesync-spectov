import { request } from "./utils/httpClient.js";

function sendJson(path, method, data, options = {}) {
  return request(path, {
    ...options,
    method,
    body: JSON.stringify(data),
  });
}

// Dashboard API

export function getDashboards(options) {
  return request("/dashboards", options);
}

export function getDashboard(id, options) {
  return request(`/dashboards/${id}`, options);
}

export function createDashboard(title, options) {
  return sendJson(
    "/dashboards",
    "POST",
    { title },
    options,
  );
}

export function updateDashboard(id, data, options) {
  return sendJson(
    `/dashboards/${id}`,
    "PUT",
    data,
    options,
  );
}

export function deleteDashboard(id, options) {
  return request(`/dashboards/${id}`, { ...options, method: "DELETE" });
}

// Working-state API

export function saveState(data, options) {
  return sendJson(
    "/state",
    "PUT",
    data,
    options,
  );
}

export function getLatestState(options) {
  return request("/state/latest", options);
}

export function getStateSessions(options) {
  return request("/state/sessions", options);
}

// Device API

export function getDevices(options) {
  return request("/devices", options);
}

export function getStateHistory(before, options) {
  return request(`/state/history${before ? `?before=${encodeURIComponent(before)}` : ""}`, options);
}
export function preserveState(data, options) {
  return sendJson("/state/history", "POST", data, options);
}
