import { useCallback, useEffect, useRef, useState } from "react";

import { createSnapshot } from "../state/snapshot.js";

import { persistLocally } from "../services/snapshotService.js";

import { observeSnapshot } from "../storage/snapshotObserver.js";

import { getLocalSnapshot } from "../storage/snapshotStorage.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import { retrySnapshotNow } from "../storage/syncQueue.js";

import {
  CAPTURE_STATUS,
  resolveCaptureStatus,
} from "../state/captureStatus.js";

import { useSyncActions, useSyncState } from "./useSync.js";

export function useStateCapture(state, enabled) {
  const { notifyQueueChanged } = useSyncActions();

  const engineState = useSyncState();

  const localWriteRef = useRef(Promise.resolve());
  const latestRecordRef = useRef(null);
  const mountedRef = useRef(false);

  const [capture, setCapture] = useState({
    source: null,
    status: CAPTURE_STATUS.IDLE,
    error: "",
    record: null,
  });

  const [observed, setObserved] = useState(null);

  const [retryVersion, setRetryVersion] = useState(0);

  // Track component lifecycle.
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Persist editor state changes to IndexedDB.
  useEffect(() => {
    if (!enabled || !state.dashboardId) {
      return;
    }

    let active = true;

    const write = localWriteRef.current
      .catch(() => {})
      .then(async () => {
        if (active && mountedRef.current) {
          setCapture({
            source: state,
            status: CAPTURE_STATUS.LOCAL_SAVING,
            error: "",
            record: null,
          });
        }

        const snapshot = createSnapshot(state);

        const record = await persistLocally(snapshot);

        latestRecordRef.current = record;

        // Notify only after durable persistence.
        notifyQueueChanged();

        if (active && mountedRef.current) {
          setCapture({
            source: state,
            status: CAPTURE_STATUS.PENDING,
            error: "",
            record,
          });
        }

        return record;
      });

    localWriteRef.current = write;

    void write.catch((error) => {
      if (active && mountedRef.current) {
        setCapture({
          source: state,
          status: CAPTURE_STATUS.LOCAL_ERROR,
          error: error?.message ?? "Local persistence failed",
          record: null,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [state, enabled, retryVersion, notifyQueueChanged]);

  const deviceId = capture.record?.deviceId;
  const dashboardId = capture.record?.dashboardId;

  // Observe the current dashboard's durable record.
  useEffect(() => {
    if (!deviceId || !dashboardId) {
      return;
    }

    let active = true;

    const unsubscribe = observeSnapshot({
      deviceId,
      dashboardId,

      onChange(record) {
        if (active) {
          setObserved({
            deviceId,
            dashboardId,
            record: record ?? null,
            error: "",
          });
        }
      },

      onError(error) {
        if (active) {
          setObserved({
            deviceId,
            dashboardId,
            record: null,
            error: error?.message ?? "Unable to observe local snapshot",
          });
        }
      },
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [deviceId, dashboardId]);

  // Flush guarantees local persistence only.
  const flush = useCallback(async () => {
    while (true) {
      const pendingWrite = localWriteRef.current;

      await pendingWrite;

      if (pendingWrite === localWriteRef.current) {
        return;
      }
    }
  }, []);

  const retry = useCallback(async () => {
    try {
      await flush();
    } catch {
      // Retry local capture instead of uploading
      // a potentially outdated record.
      setRetryVersion((version) => version + 1);
      return;
    }

    const previous = latestRecordRef.current;

    if (!previous || previous.dashboardId !== state.dashboardId) {
      return;
    }

    const current = await getLocalSnapshot(
      previous.deviceId,
      previous.dashboardId,
    );

    if (!current) {
      return;
    }

    const updated = await retrySnapshotNow(getSnapshotIdentity(current));

    if (updated) {
      notifyQueueChanged();
    }
  }, [flush, notifyQueueChanged, state.dashboardId]);

  const captureIsCurrent = capture.source === state;

  const observationMatches =
    observed?.deviceId === deviceId && observed?.dashboardId === dashboardId;

  const observedRecord = observationMatches ? observed?.record : null;

  const record =
    observedRecord && observedRecord.revision >= capture.record?.revision
      ? observedRecord
      : capture.record;

  const localStatus = !enabled
    ? CAPTURE_STATUS.IDLE
    : !captureIsCurrent
      ? CAPTURE_STATUS.LOCAL_SAVING
      : capture.status;

  const observationError = observationMatches ? observed?.error : "";

  let status = resolveCaptureStatus({
    localStatus,
    record,
    online: engineState.online,
    activeSnapshot: engineState.activeSnapshot,
  });

  if (localStatus === CAPTURE_STATUS.PENDING && observationError) {
    status = CAPTURE_STATUS.OBSERVATION_ERROR;
  }

  const error =
    status === CAPTURE_STATUS.LOCAL_ERROR
      ? capture.error
      : status === CAPTURE_STATUS.OBSERVATION_ERROR
        ? observationError
        : (record?.lastError?.message ?? "");

  return {
    status,
    error,
    // Expose only the matching durable record for read-only presentation.
    persistedRecord: enabled && captureIsCurrent && !observationError && record?.snapshot?.snapshotId === capture.record?.snapshot?.snapshotId && record?.dashboardId === state.dashboardId ? record : null,
    flush,
    retry,
  };
}
