import { useEffect, useState } from "react";

import { liveQuery } from "dexie";

import { getSyncSessions } from "../storage/syncSessions.js";

export function useSyncSessions() {
  const [state, setState] = useState({
    sessions: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    let active = true;

    const subscription = liveQuery(getSyncSessions).subscribe({
      next(sessions) {
        if (!active) {
          return;
        }

        setState({
          sessions,
          loading: false,
          error: null,
        });
      },

      error(error) {
        if (!active) {
          return;
        }

        setState((previous) => ({
          ...previous,
          loading: false,
          error: error?.message ?? "Unable to load synchronization sessions",
        }));
      },
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return state;
}
