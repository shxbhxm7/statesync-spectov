import { liveQuery } from "dexie";

import { getLocalSnapshot } from "./snapshotStorage.js";

export function observeSnapshot({
  deviceId,
  dashboardId,
  onChange,
  onError = console.error,
  readSnapshot = getLocalSnapshot,
  observe = liveQuery,
}) {
  if (typeof onChange !== "function") {
    throw new TypeError("Snapshot observer requires an onChange callback");
  }

  const subscription = observe(() =>
    readSnapshot(deviceId, dashboardId),
  ).subscribe({
    next: onChange,
    error: onError,
  });

  return () => {
    subscription.unsubscribe();
  };
}
