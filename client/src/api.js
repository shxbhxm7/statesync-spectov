async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

export function getDashboards() {
  return request("/dashboards");
}

export function getDashboard(id) {
  return request(`/dashboards/${id}`);
}

export function createDashboard(title) {
  return request("/dashboards", {
    method: "POST",
    body: JSON.stringify({ title }),
  });
}

export function updateDashboard(id, data) {
  return request(`/dashboards/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function saveState(data) {
  return request("/state", {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function getLatestState() {
  return request("/state/latest");
}

export function getDevices() {
  return request("/devices");
}
