export function getSnapshotKey({ deviceId, dashboardId }) {
  return [deviceId, dashboardId];
}

export function getSnapshotIdentity(record) {
  return {
    deviceId: record.deviceId,
    dashboardId: record.dashboardId,
    snapshotId: record.snapshot.snapshotId,
    revision: record.revision,
  };
}

export function matchesSnapshotIdentity(record, identity) {
  return Boolean(
    record &&
    record.deviceId === identity.deviceId &&
    record.dashboardId === identity.dashboardId &&
    record.snapshot.snapshotId === identity.snapshotId &&
    record.revision === identity.revision,
  );
}
