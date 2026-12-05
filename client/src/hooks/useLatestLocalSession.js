import { getLatestLocalSession } from "../services/sessionService.js";

import { useObservedQuery } from "./useObservedQuery.js";

export function useLatestLocalSession() {
  const {
    data: session,
    loading,
    error,
  } = useObservedQuery(
    getLatestLocalSession,
    null,
    "Unable to retrieve local working state",
  );

  return {
    session,
    loading,
    error,
  };
}
