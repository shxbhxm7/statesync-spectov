import { useContext } from "react";

import { SyncContext } from "../context/SyncContext.js";

export function useSync() {
  const context = useContext(SyncContext);

  if (!context) {
    throw new Error("useSync must be used within SyncProvider");
  }

  return context;
}

export function useSyncState() {
  return useSync().engineState;
}

export function useSyncActions() {
  return useSync().actions;
}

export function useSyncQueue() {
  const { queueSummary, queueLoading, queueError } = useSync();

  return {
    summary: queueSummary,
    loading: queueLoading,
    error: queueError,
  };
}
