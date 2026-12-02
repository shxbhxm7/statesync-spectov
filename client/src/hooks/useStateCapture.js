import { useEffect, useRef, useState, useCallback } from "react";

import { saveState } from "../api.js";

import { createSnapshot, toStateRequest } from "../state/snapshot.js";

import { createCaptureController } from "../state/stateCapture.js";

export function useStateCapture(state, enabled) {
  const controllerRef = useRef(null);

  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const controller = createCaptureController({
      persist: (snapshot) => saveState(toStateRequest(snapshot)),

      onStatus: (nextStatus, cause) => {
        if (!active) return;

        setStatus(nextStatus);
        setError(cause?.message ?? "");
      },
    });

    controllerRef.current = controller;

    function handleVisibilityChange() {
      if (document.visibilityState === "hidden") {
        void controller.flush().catch(() => {});
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;

      document.removeEventListener("visibilitychange", handleVisibilityChange);

      controller.dispose();

      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!enabled || !state.dashboardId) return;

    try {
      const snapshot = createSnapshot(state);

      controllerRef.current?.schedule(snapshot);
    } catch (cause) {
      setStatus("error");
      setError(cause.message);
    }
  }, [state, enabled]);

  const flush = useCallback(async () => {
    await controllerRef.current?.flush();
  }, []);

  return {
    status,
    error,
    flush,
  };
}
