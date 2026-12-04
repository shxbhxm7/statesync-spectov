// @vitest-environment jsdom

import "../test/indexedDBSetup.js";
import "../test/reactSetup.js";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

import SyncProvider from "../context/SyncProvider.jsx";

import { useStateCapture } from "./useStateCapture.js";

import { createMockSyncEngine } from "../test/mockSyncEngine.js";

import { makeEditorState } from "../test/editorStateFixture.js";

import { clearSnapshotDatabase } from "../test/clearSnapshotDatabase.js";

import { createDeferred } from "../test/deferred.js";

import { db } from "../storage/database.js";

import { SYNC_STATUS } from "../storage/snapshotStorage.js";

import { acknowledgeSnapshot } from "../storage/syncQueue.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import { CAPTURE_STATUS } from "../state/captureStatus.js";

import { ENGINE_STATUS } from "../sync/syncEngineConfig.js";

import * as snapshotService from "../services/snapshotService.js";

function renderCapture({
  state = makeEditorState(),
  enabled = true,
  online = true,
} = {}) {
  const mock = createMockSyncEngine({
    online,
  });

  function Wrapper({ children }) {
    return (
      <SyncProvider createEngine={mock.createEngine}>{children}</SyncProvider>
    );
  }

  const hook = renderHook(
    ({ state, enabled }) => useStateCapture(state, enabled),
    {
      initialProps: {
        state,
        enabled,
      },

      wrapper: Wrapper,
    },
  );

  return {
    ...hook,
    mock,
    engine: mock.engine,
  };
}

async function readSnapshots() {
  return db.snapshots.toArray();
}

async function readOnlySnapshot() {
  const records = await readSnapshots();

  expect(records).toHaveLength(1);

  return records[0];
}

async function flushCapture(result) {
  await act(async () => {
    await result.current.flush();
  });
}

async function waitForCaptureStatus(result, status) {
  await waitFor(() => {
    expect(result.current.status).toBe(status);
  });
}

beforeEach(async () => {
  localStorage.clear();

  await clearSnapshotDatabase();
});

afterEach(async () => {
  cleanup();

  await clearSnapshotDatabase();

  localStorage.clear();
});

describe("useStateCapture automatic persistence", () => {
  it("automatically persists the initial editor state", async () => {
    const state = makeEditorState();

    const { result } = renderCapture({
      state,
    });

    await flushCapture(result);

    const record = await readOnlySnapshot();

    expect(record.dashboardId).toBe(state.dashboardId);

    expect(record.snapshot.state.document.title).toBe(state.title);

    expect(record.revision).toBe(1);

    expect(record.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("preserves workflow and document information", async () => {
    const state = makeEditorState({
      title: "Revenue Dashboard",
      step: 2,
      unsavedChanges: 4,
      baseVersion: 3,
    });

    const { result } = renderCapture({
      state,
    });

    await flushCapture(result);

    const { snapshot } = await readOnlySnapshot();

    expect(snapshot.state.workflow.step).toBe(2);

    expect(snapshot.state.document.title).toBe("Revenue Dashboard");

    expect(snapshot.state.document.unsavedChanges).toBe(4);

    expect(snapshot.state.document.baseVersion).toBe(3);
  });

  it("preserves selected widget and scroll position", async () => {
    const state = makeEditorState({
      widgets: [
        {
          id: "widget-1",
          type: "bar",
          title: "Revenue",
        },
      ],

      selectedWidgetId: "widget-1",
      scrollPosition: 450,
    });

    const { result } = renderCapture({
      state,
    });

    await flushCapture(result);

    const { snapshot } = await readOnlySnapshot();

    expect(snapshot.state.ui.selectedWidgetId).toBe("widget-1");

    expect(snapshot.state.ui.scrollPosition).toBe(450);

    expect(snapshot.state.document.widgets).toHaveLength(1);
  });

  it("does not capture when disabled", async () => {
    const { result, engine } = renderCapture({
      enabled: false,
    });

    await flushCapture(result);

    expect(await readSnapshots()).toHaveLength(0);

    expect(result.current.status).toBe(CAPTURE_STATUS.IDLE);

    expect(engine.notifyQueueChanged).not.toHaveBeenCalled();
  });

  it("does not capture without a dashboard ID", async () => {
    const { result, engine } = renderCapture({
      state: makeEditorState({
        dashboardId: null,
      }),
    });

    await flushCapture(result);

    expect(await readSnapshots()).toHaveLength(0);

    expect(engine.notifyQueueChanged).not.toHaveBeenCalled();
  });

  it("starts capturing when enabled", async () => {
    const state = makeEditorState();

    const { result, rerender } = renderCapture({
      state,
      enabled: false,
    });

    expect(await readSnapshots()).toHaveLength(0);

    rerender({
      state,
      enabled: true,
    });

    await flushCapture(result);

    expect(await readSnapshots()).toHaveLength(1);
  });

  it("notifies the synchronization engine after persistence", async () => {
    const { result, engine } = renderCapture();

    await flushCapture(result);

    expect(await readSnapshots()).toHaveLength(1);

    expect(engine.notifyQueueChanged).toHaveBeenCalledTimes(1);
  });
});

describe("useStateCapture revision management", () => {
  it("creates a newer revision when editor state changes", async () => {
    const initialState = makeEditorState();

    const { result, rerender } = renderCapture({
      state: initialState,
    });

    await flushCapture(result);

    const firstRecord = await readOnlySnapshot();

    rerender({
      state: {
        ...initialState,
        title: "Updated Dashboard",
        unsavedChanges: 1,
      },

      enabled: true,
    });

    await flushCapture(result);

    const latestRecord = await readOnlySnapshot();

    expect(latestRecord.revision).toBe(firstRecord.revision + 1);

    expect(latestRecord.snapshot.snapshotId).not.toBe(
      firstRecord.snapshot.snapshotId,
    );

    expect(latestRecord.snapshot.state.document.title).toBe(
      "Updated Dashboard",
    );

    expect(latestRecord.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("preserves the latest state across rapid updates", async () => {
    const initialState = makeEditorState();

    const { result, rerender } = renderCapture({
      state: initialState,
    });

    for (let index = 1; index <= 5; index += 1) {
      rerender({
        state: {
          ...initialState,
          title: `Dashboard revision ${index}`,
          unsavedChanges: index,
        },

        enabled: true,
      });
    }

    await flushCapture(result);

    const record = await readOnlySnapshot();

    expect(record.snapshot.state.document.title).toBe("Dashboard revision 5");

    expect(record.snapshot.state.document.unsavedChanges).toBe(5);

    expect(record.revision).toBeGreaterThan(1);
  });

  it("does not create another revision for the same state reference", async () => {
    const state = makeEditorState();

    const { result, rerender } = renderCapture({
      state,
    });

    await flushCapture(result);

    const firstRecord = await readOnlySnapshot();

    rerender({
      state,
      enabled: true,
    });

    await flushCapture(result);

    const latestRecord = await readOnlySnapshot();

    expect(latestRecord.revision).toBe(firstRecord.revision);
  });

  it("preserves independent dashboard sessions", async () => {
    const firstState = makeEditorState({
      dashboardId: 1,
      title: "Dashboard One",
    });

    const { result, rerender } = renderCapture({
      state: firstState,
    });

    await flushCapture(result);

    rerender({
      state: makeEditorState({
        dashboardId: 2,
        title: "Dashboard Two",
      }),

      enabled: true,
    });

    await flushCapture(result);

    const records = await readSnapshots();

    expect(records).toHaveLength(2);

    const first = records.find((record) => record.dashboardId === 1);

    const second = records.find((record) => record.dashboardId === 2);

    expect(first.revision).toBe(1);

    expect(second.revision).toBe(1);

    expect(first.snapshot.state.document.title).toBe("Dashboard One");

    expect(second.snapshot.state.document.title).toBe("Dashboard Two");
  });
});

describe("useStateCapture synchronization status", () => {
  it("reports pending after local persistence", async () => {
    const { result } = renderCapture();

    await flushCapture(result);

    await waitForCaptureStatus(result, CAPTURE_STATUS.PENDING);
  });

  it("preserves state when initially offline", async () => {
    const { result } = renderCapture({
      online: false,
    });

    await flushCapture(result);

    await waitForCaptureStatus(result, CAPTURE_STATUS.OFFLINE);

    const record = await readOnlySnapshot();

    expect(record.syncStatus).toBe(SYNC_STATUS.PENDING);
  });

  it("reacts to connectivity changes", async () => {
    const { result, mock } = renderCapture({
      online: false,
    });

    await flushCapture(result);

    await waitForCaptureStatus(result, CAPTURE_STATUS.OFFLINE);

    act(() => {
      mock.updateState({
        online: true,
        status: ENGINE_STATUS.IDLE,
      });
    });

    await waitForCaptureStatus(result, CAPTURE_STATUS.PENDING);
  });

  it("reports synchronization in progress for the active revision", async () => {
    const { result, mock } = renderCapture();

    await flushCapture(result);

    const record = await readOnlySnapshot();

    act(() => {
      mock.updateState({
        status: ENGINE_STATUS.SYNCING,

        activeSnapshot: getSnapshotIdentity(record),
      });
    });

    await waitForCaptureStatus(result, CAPTURE_STATUS.SYNCING);
  });

  it("reacts to a successful snapshot acknowledgement", async () => {
    const { result } = renderCapture();

    await flushCapture(result);

    const record = await readOnlySnapshot();

    await act(async () => {
      const acknowledged = await acknowledgeSnapshot(
        getSnapshotIdentity(record),
      );

      expect(acknowledged).toBe(true);
    });

    await waitForCaptureStatus(result, CAPTURE_STATUS.SYNCED);
  });

  it("returns to pending after modifying a synchronized snapshot", async () => {
    const state = makeEditorState();

    const { result, rerender } = renderCapture({
      state,
    });

    await flushCapture(result);

    const record = await readOnlySnapshot();

    await act(async () => {
      await acknowledgeSnapshot(getSnapshotIdentity(record));
    });

    await waitForCaptureStatus(result, CAPTURE_STATUS.SYNCED);

    rerender({
      state: {
        ...state,
        title: "New unsaved changes",
        unsavedChanges: 1,
      },

      enabled: true,
    });

    await flushCapture(result);

    await waitForCaptureStatus(result, CAPTURE_STATUS.PENDING);
  });
});

describe("useStateCapture persistence recovery", () => {
  it("reports local persistence failures", async () => {
    vi.spyOn(snapshotService, "persistLocally").mockRejectedValueOnce(
      new Error("Local storage unavailable"),
    );

    const { result, engine } = renderCapture();

    await act(async () => {
      await expect(result.current.flush()).rejects.toThrow(
        "Local storage unavailable",
      );
    });

    await waitForCaptureStatus(result, CAPTURE_STATUS.LOCAL_ERROR);

    expect(result.current.error).toBe("Local storage unavailable");

    expect(engine.notifyQueueChanged).not.toHaveBeenCalled();

    expect(await readSnapshots()).toHaveLength(0);
  });

  it("recovers from a local persistence failure", async () => {
    vi.spyOn(snapshotService, "persistLocally").mockRejectedValueOnce(
      new Error("Temporary storage failure"),
    );

    const { result } = renderCapture();

    await act(async () => {
      await expect(result.current.flush()).rejects.toThrow(
        "Temporary storage failure",
      );
    });

    await waitForCaptureStatus(result, CAPTURE_STATUS.LOCAL_ERROR);

    await act(async () => {
      await result.current.retry();
    });

    await flushCapture(result);

    await waitForCaptureStatus(result, CAPTURE_STATUS.PENDING);

    const record = await readOnlySnapshot();

    expect(record.revision).toBe(1);
  });
});

describe("useStateCapture flush guarantees", () => {
  it("waits for an unfinished local persistence operation", async () => {
    const deferred = createDeferred();

    const originalPersist = snapshotService.persistLocally;

    const persistence = vi
      .spyOn(snapshotService, "persistLocally")
      .mockImplementationOnce(async (snapshot) => {
        await deferred.promise;

        return originalPersist(snapshot);
      });

    const { result } = renderCapture();

    let flushPromise;

    try {
      await waitFor(() => {
        expect(persistence).toHaveBeenCalledTimes(1);
      });

      let completed = false;

      flushPromise = result.current.flush().then(() => {
        completed = true;
      });

      await Promise.resolve();

      expect(completed).toBe(false);

      await act(async () => {
        deferred.resolve();

        await flushPromise;
      });

      expect(completed).toBe(true);

      expect(await readSnapshots()).toHaveLength(1);
    } finally {
      deferred.resolve();

      if (flushPromise) {
        await act(async () => {
          await flushPromise;
        });
      } else {
        await flushCapture(result);
      }
    }
  });

  it("allows an already scheduled write to finish after unmount", async () => {
    const deferred = createDeferred();

    const originalPersist = snapshotService.persistLocally;

    const persistence = vi
      .spyOn(snapshotService, "persistLocally")
      .mockImplementationOnce(async (snapshot) => {
        await deferred.promise;

        return originalPersist(snapshot);
      });

    const { result, unmount } = renderCapture();

    const flush = result.current.flush;

    try {
      await waitFor(() => {
        expect(persistence).toHaveBeenCalledTimes(1);
      });

      unmount();

      deferred.resolve();

      await flush();

      const record = await readOnlySnapshot();

      expect(record.snapshot.state.document.title).toBe("Test Dashboard");
    } finally {
      deferred.resolve();

      await flush();
    }
  });
});
