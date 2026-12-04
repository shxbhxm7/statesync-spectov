// @vitest-environment jsdom

import "fake-indexeddb/auto";

import "../test/reactSetup.js";

import { StrictMode } from "react";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  act,
  cleanup,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import SyncProvider from "./SyncProvider.jsx";

import {
  useSyncState,
  useSyncQueue,
  useSyncActions,
} from "../hooks/useSync.js";

import { createMockSyncEngine } from "../test/mockSyncEngine.js";

import { renderWithSync } from "../test/renderWithSync.jsx";

import { makeSnapshot } from "../test/snapshotFixture.js";

import { db } from "../storage/database.js";

import { saveLocalSnapshot } from "../storage/snapshotStorage.js";

import { acknowledgeSnapshot } from "../storage/syncQueue.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import { ENGINE_STATUS } from "../sync/syncEngineConfig.js";

function EngineStateProbe() {
  const state = useSyncState();

  return (
    <div>
      <span data-testid="engine-status">{state.status}</span>

      <span data-testid="engine-running">{String(state.running)}</span>

      <span data-testid="engine-online">{String(state.online)}</span>
    </div>
  );
}

function QueueProbe() {
  const { summary, loading, error } = useSyncQueue();

  return (
    <div>
      <span data-testid="queue-loading">{String(loading)}</span>

      <span data-testid="queue-total">{summary.total}</span>

      <span data-testid="queue-outstanding">{summary.outstanding}</span>

      <span data-testid="queue-error">{error ?? ""}</span>
    </div>
  );
}

function ActionsProbe() {
  const { flush, wake, notifyQueueChanged } = useSyncActions();

  return (
    <div>
      <button type="button" onClick={() => void flush()}>
        Flush
      </button>

      <button type="button" onClick={() => wake({ immediate: true })}>
        Wake
      </button>

      <button type="button" onClick={notifyQueueChanged}>
        Notify
      </button>
    </div>
  );
}

async function clearDatabase() {
  await db.transaction("rw", db.snapshots, db.revisionCounters, async () => {
    await db.snapshots.clear();
    await db.revisionCounters.clear();
  });
}

beforeEach(async () => {
  await clearDatabase();
});

afterEach(async () => {
  cleanup();

  await clearDatabase();
});

describe("SyncProvider lifecycle", () => {
  it("creates and starts the engine on mount", () => {
    const { mock, engine } = renderWithSync(<EngineStateProbe />);

    expect(mock.createEngine).toHaveBeenCalledTimes(1);

    expect(engine.start).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("engine-running")).toHaveTextContent("true");
  });

  it("stops the engine on unmount", () => {
    const { engine, unmount } = renderWithSync(<EngineStateProbe />);

    unmount();

    expect(engine.stop).toHaveBeenCalledTimes(1);

    expect(engine.getState().running).toBe(false);
  });

  it("removes engine subscriptions on unmount", () => {
    const { mock, unmount } = renderWithSync(<EngineStateProbe />);

    expect(mock.getActiveSubscriptions()).toBe(1);

    unmount();

    expect(mock.getActiveSubscriptions()).toBe(0);
  });

  it("does not start a disabled provider", () => {
    const { engine } = renderWithSync(<EngineStateProbe />, {
      enabled: false,
    });

    expect(engine.start).not.toHaveBeenCalled();

    expect(screen.getByTestId("engine-running")).toHaveTextContent("false");
  });

  it("starts the engine when enabled", () => {
    const mock = createMockSyncEngine();

    const { rerender } = render(
      <SyncProvider enabled={false} createEngine={mock.createEngine}>
        <EngineStateProbe />
      </SyncProvider>,
    );

    expect(mock.engine.start).not.toHaveBeenCalled();

    rerender(
      <SyncProvider enabled createEngine={mock.createEngine}>
        <EngineStateProbe />
      </SyncProvider>,
    );

    expect(mock.engine.start).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("engine-running")).toHaveTextContent("true");
  });

  it("stops the engine when disabled", () => {
    const mock = createMockSyncEngine();

    const { rerender } = render(
      <SyncProvider enabled createEngine={mock.createEngine}>
        <EngineStateProbe />
      </SyncProvider>,
    );

    rerender(
      <SyncProvider enabled={false} createEngine={mock.createEngine}>
        <EngineStateProbe />
      </SyncProvider>,
    );

    expect(mock.engine.stop).toHaveBeenCalledTimes(1);

    expect(screen.getByTestId("engine-running")).toHaveTextContent("false");
  });

  it("reuses the engine across re-renders", () => {
    const { mock, engine, rerender } = renderWithSync(<EngineStateProbe />);

    rerender(<EngineStateProbe />);
    rerender(<EngineStateProbe />);

    expect(mock.createEngine).toHaveBeenCalledTimes(1);

    expect(engine.start).toHaveBeenCalledTimes(1);
  });

  it("keeps the engine running when children change", () => {
    const { engine, rerender } = renderWithSync(<div>Editor</div>);

    rerender(<div>Home</div>);

    expect(screen.getByText("Home")).toBeInTheDocument();

    expect(engine.start).toHaveBeenCalledTimes(1);

    expect(engine.stop).not.toHaveBeenCalled();

    expect(engine.getState().running).toBe(true);
  });

  it("balances lifecycle operations in StrictMode", () => {
    const mock = createMockSyncEngine();

    const { unmount } = render(
      <StrictMode>
        <SyncProvider createEngine={mock.createEngine}>
          <EngineStateProbe />
        </SyncProvider>
      </StrictMode>,
    );

    expect(mock.engine.getState().running).toBe(true);

    expect(mock.getActiveSubscriptions()).toBe(1);

    expect(
      mock.engine.start.mock.calls.length - mock.engine.stop.mock.calls.length,
    ).toBe(1);

    unmount();

    expect(mock.getActiveSubscriptions()).toBe(0);

    expect(mock.engine.start.mock.calls.length).toBe(
      mock.engine.stop.mock.calls.length,
    );

    expect(mock.engine.getState().running).toBe(false);
  });
});

describe("SyncProvider reactive engine state", () => {
  it("exposes the initial online engine state", () => {
    renderWithSync(<EngineStateProbe />);

    expect(screen.getByTestId("engine-status")).toHaveTextContent(
      ENGINE_STATUS.IDLE,
    );

    expect(screen.getByTestId("engine-online")).toHaveTextContent("true");
  });

  it("exposes the initial offline engine state", () => {
    const mock = createMockSyncEngine({
      online: false,
    });

    renderWithSync(<EngineStateProbe />, { mock });

    expect(screen.getByTestId("engine-status")).toHaveTextContent(
      ENGINE_STATUS.OFFLINE,
    );

    expect(screen.getByTestId("engine-online")).toHaveTextContent("false");
  });

  it("updates consumers when engine state changes", () => {
    const { mock } = renderWithSync(<EngineStateProbe />);

    act(() => {
      mock.updateState({
        status: ENGINE_STATUS.SYNCING,
      });
    });

    expect(screen.getByTestId("engine-status")).toHaveTextContent(
      ENGINE_STATUS.SYNCING,
    );
  });

  it("updates consumers when connectivity changes", () => {
    const { mock } = renderWithSync(<EngineStateProbe />);

    act(() => {
      mock.updateState({
        online: false,
        status: ENGINE_STATUS.OFFLINE,
      });
    });

    expect(screen.getByTestId("engine-online")).toHaveTextContent("false");

    expect(screen.getByTestId("engine-status")).toHaveTextContent(
      ENGINE_STATUS.OFFLINE,
    );

    act(() => {
      mock.updateState({
        online: true,
        status: ENGINE_STATUS.IDLE,
      });
    });

    expect(screen.getByTestId("engine-online")).toHaveTextContent("true");

    expect(screen.getByTestId("engine-status")).toHaveTextContent(
      ENGINE_STATUS.IDLE,
    );
  });
});

describe("SyncProvider queue observation", () => {
  it("loads an empty queue", async () => {
    renderWithSync(<QueueProbe />);

    await waitFor(() => {
      expect(screen.getByTestId("queue-loading")).toHaveTextContent("false");
    });

    expect(screen.getByTestId("queue-total")).toHaveTextContent("0");

    expect(screen.getByTestId("queue-outstanding")).toHaveTextContent("0");

    expect(screen.getByTestId("queue-error")).toBeEmptyDOMElement();
  });

  it("loads previously persisted sessions", async () => {
    await saveLocalSnapshot(makeSnapshot());

    renderWithSync(<QueueProbe />);

    await waitFor(() => {
      expect(screen.getByTestId("queue-total")).toHaveTextContent("1");
    });

    expect(screen.getByTestId("queue-outstanding")).toHaveTextContent("1");
  });

  it("reacts to newly persisted snapshots", async () => {
    renderWithSync(<QueueProbe />);

    await waitFor(() => {
      expect(screen.getByTestId("queue-loading")).toHaveTextContent("false");
    });

    await act(async () => {
      await saveLocalSnapshot(makeSnapshot());
    });

    await waitFor(() => {
      expect(screen.getByTestId("queue-total")).toHaveTextContent("1");

      expect(screen.getByTestId("queue-outstanding")).toHaveTextContent("1");
    });
  });

  it("updates outstanding count after acknowledgement", async () => {
    const record = await saveLocalSnapshot(makeSnapshot());

    renderWithSync(<QueueProbe />);

    await waitFor(() => {
      expect(screen.getByTestId("queue-outstanding")).toHaveTextContent("1");
    });

    await act(async () => {
      await acknowledgeSnapshot(getSnapshotIdentity(record));
    });

    await waitFor(() => {
      expect(screen.getByTestId("queue-outstanding")).toHaveTextContent("0");
    });

    expect(screen.getByTestId("queue-total")).toHaveTextContent("1");
  });

  it("observes the queue even when synchronization is disabled", async () => {
    const { engine } = renderWithSync(<QueueProbe />, {
      enabled: false,
    });

    await act(async () => {
      await saveLocalSnapshot(makeSnapshot());
    });

    await waitFor(() => {
      expect(screen.getByTestId("queue-outstanding")).toHaveTextContent("1");
    });

    expect(engine.start).not.toHaveBeenCalled();
  });
});

describe("SyncProvider synchronization actions", () => {
  it("exposes the flush command", async () => {
    const user = userEvent.setup();

    const { engine } = renderWithSync(<ActionsProbe />);

    await user.click(
      screen.getByRole("button", {
        name: "Flush",
      }),
    );

    expect(engine.flush).toHaveBeenCalledTimes(1);
  });

  it("exposes the wake command", async () => {
    const user = userEvent.setup();

    const { engine } = renderWithSync(<ActionsProbe />);

    await user.click(
      screen.getByRole("button", {
        name: "Wake",
      }),
    );

    expect(engine.wake).toHaveBeenCalledWith({
      immediate: true,
    });
  });

  it("exposes the queue notification command", async () => {
    const user = userEvent.setup();

    const { engine } = renderWithSync(<ActionsProbe />);

    await user.click(
      screen.getByRole("button", {
        name: "Notify",
      }),
    );

    expect(engine.notifyQueueChanged).toHaveBeenCalledTimes(1);
  });

  it("keeps synchronization actions stable across state updates", () => {
    const mock = createMockSyncEngine();

    function Wrapper({ children }) {
      return (
        <SyncProvider createEngine={mock.createEngine}>{children}</SyncProvider>
      );
    }

    const { result } = renderHook(() => useSyncActions(), {
      wrapper: Wrapper,
    });

    const initialActions = result.current;

    act(() => {
      mock.updateState({
        status: ENGINE_STATUS.SYNCING,
      });
    });

    expect(result.current).toBe(initialActions);
  });
});

describe("SyncProvider context protection", () => {
  it.each([
    ["useSyncState", useSyncState],
    ["useSyncQueue", useSyncQueue],
    ["useSyncActions", useSyncActions],
  ])("%s rejects usage outside SyncProvider", (_name, hook) => {
    expect(() => {
      renderHook(hook);
    }).toThrow();
  });
});
