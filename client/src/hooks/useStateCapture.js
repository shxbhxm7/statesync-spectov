import { useEffect, useRef, useState, useCallback } from "react";

import { createSnapshot } from "../state/snapshot.js";

import { createCaptureController } from "../state/stateCapture.js";

import {
  persistLocally,
  synchronizeSnapshot,
} from "../services/snapshotService.js";

export function useStateCapture(state, enabled) {
  const controllerRef = useRef(null);
  const localWriteRef = useRef(Promise.resolve());

  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    function reportStatus(nextStatus, cause) {
      if (!active) return;

      setStatus(nextStatus);
      setError(cause?.message ?? "");
    }

    const controller = createCaptureController({
      persist: synchronizeSnapshot,

      onStatus: (nextStatus, cause) => {
        if (nextStatus === "error" && !navigator.onLine) {
          reportStatus("offline");
          return;
        }

        reportStatus(nextStatus, cause);
      },
    });

    controllerRef.current = controller;

    async function flushPending() {
      try {
        await localWriteRef.current;
        await controller.flush();
      } catch {
        // Persistence errors are reported by the capture flow.
      }
    }

    function handleOnline() {
      void flushPending();
    }

    function handleOffline() {
      reportStatus("offline");
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        void flushPending();
      }
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;

      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      document.removeEventListener("visibilitychange", handleVisibilityChange);

      controller.dispose();

      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!enabled || !state.dashboardId) return;

    const controller = controllerRef.current;

    const write = localWriteRef.current
      .catch(() => {})
      .then(async () => {
        const snapshot = createSnapshot(state);

        if (controllerRef.current === controller) {
          setStatus("local-saving");
          setError("");
        }

        await persistLocally(snapshot);

        if (controllerRef.current !== controller) {
          return;
        }

        controller?.schedule(snapshot);

        if (!navigator.onLine) {
          setStatus("offline");
        }
      });

    localWriteRef.current = write;

    void write.catch((cause) => {
      if (controllerRef.current === controller) {
        setStatus("local-error");
        setError(cause.message);
      }
    });
  }, [state, enabled]);

  const flush = useCallback(async () => {
    await localWriteRef.current;

    if (!navigator.onLine) {
      return;
    }

    await controllerRef.current?.flush();
  }, []);

  return {
    status,
    error,
    flush,
  };
}
