import { liveQuery } from "dexie";

import { getQueueSummary } from "../storage/syncQueue.js";

import { SYNC_STATUS } from "../storage/syncStatus.js";

export function createQueueSummary() {
  return {
    ...Object.fromEntries(
      Object.values(SYNC_STATUS).map((status) => [status, 0]),
    ),

    total: 0,
    outstanding: 0,
  };
}

export function observeQueue({
  onChange,
  onError = console.error,
  readSummary = getQueueSummary,
  observe = liveQuery,
} = {}) {
  if (typeof onChange !== "function") {
    throw new TypeError("Queue observer requires an onChange callback");
  }

  const subscription = observe(readSummary).subscribe({
    next: onChange,
    error: onError,
  });

  return () => {
    subscription.unsubscribe();
  };
}
