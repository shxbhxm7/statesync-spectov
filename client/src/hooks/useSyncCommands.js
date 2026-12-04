import { useCallback } from "react";

import { retrySnapshotNow } from "../storage/syncQueue.js";

import { canRetrySession } from "../sync/syncPresentation.js";

import { useSyncActions } from "./useSync.js";

export function useSyncCommands() {
  const { flush, notifyQueueChanged } = useSyncActions();

  const retrySession = useCallback(
    async (session) => {
      if (!canRetrySession(session.syncStatus)) {
        return false;
      }

      const updated = await retrySnapshotNow({
        deviceId: session.deviceId,
        dashboardId: session.dashboardId,
        snapshotId: session.snapshotId,
        revision: session.revision,
      });

      if (updated) {
        notifyQueueChanged();
      }

      return updated;
    },
    [notifyQueueChanged],
  );

  const synchronizeNow = useCallback(async () => {
    await flush();
  }, [flush]);

  return {
    retrySession,
    synchronizeNow,
  };
}
