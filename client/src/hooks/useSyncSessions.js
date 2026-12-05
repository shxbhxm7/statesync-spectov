import { getSyncSessions } from "../storage/syncSessions.js";

import { useObservedQuery } from "./useObservedQuery.js";

export function useSyncSessions() {
  const {
    data: sessions,
    loading,
    error,
  } = useObservedQuery(
    getSyncSessions,
    [],
    "Unable to load synchronization sessions",
  );

  return {
    sessions,
    loading,
    error,
  };
}
