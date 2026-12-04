import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import { SyncContext } from "./SyncContext.js";

import { createSyncEngine } from "../sync/SyncEngine.js";

import { createQueueSummary, observeQueue } from "../sync/queueObserver.js";

export default function SyncProvider({
  children,
  enabled = true,
  createEngine = createSyncEngine,
}) {
  const [engine] = useState(() => createEngine());

  const [queueSummary, setQueueSummary] = useState(createQueueSummary);

  const [queueLoading, setQueueLoading] = useState(true);

  const [queueError, setQueueError] = useState(null);

  const engineState = useSyncExternalStore(
    engine.subscribe,
    engine.getState,
    engine.getState,
  );

  // Manage the synchronization engine lifecycle.
  useEffect(() => {
    if (!enabled) {
      return;
    }

    engine.start();

    return () => {
      engine.stop();
    };
  }, [engine, enabled]);

  // Observe durable synchronization statistics.
  useEffect(() => {
    let active = true;

    const unsubscribe = observeQueue({
      onChange(summary) {
        if (!active) {
          return;
        }

        setQueueSummary(summary);
        setQueueLoading(false);
        setQueueError(null);
      },

      onError(error) {
        if (!active) {
          return;
        }

        setQueueLoading(false);

        setQueueError(
          error?.message ?? "Unable to observe synchronization queue",
        );
      },
    });

    return () => {
      active = false;

      unsubscribe();
    };
  }, []);

  const actions = useMemo(
    () => ({
      flush: engine.flush,

      wake: engine.wake,

      notifyQueueChanged: engine.notifyQueueChanged,
    }),
    [engine],
  );

  const value = useMemo(
    () => ({
      engineState,

      queueSummary,

      queueLoading,

      queueError,

      enabled,

      actions,
    }),
    [engineState, queueSummary, queueLoading, queueError, enabled, actions],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
