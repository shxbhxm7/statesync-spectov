// @vitest-environment jsdom

import "../test/reactSetup.js";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { act, cleanup, screen, waitFor, within } from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import SyncCenter from "./SyncCenter.jsx";

import { renderWithSync } from "../test/renderWithSync.jsx";

import { createMockSyncEngine } from "../test/mockSyncEngine.js";

import { clearSnapshotDatabase } from "../test/clearSnapshotDatabase.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

import { createDeferred } from "../test/deferred.js";

import {
  saveLocalSnapshot,
  getLocalSnapshot,
} from "../storage/snapshotStorage.js";

import {
  acknowledgeSnapshot,
  markSnapshotFailed,
  markSnapshotConflict,
  scheduleSnapshotRetry,
} from "../storage/syncQueue.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

import { SYNC_STATUS } from "../storage/syncStatus.js";

import { ENGINE_STATUS } from "../sync/syncEngineConfig.js";

import { ApiError, API_ERROR } from "../errors/ApiError.js";

const DEVICE_ID = "sync-center-test-device";

async function saveSession(overrides = {}) {
  return saveLocalSnapshot(
    makeSnapshot({
      deviceId: DEVICE_ID,
      dashboardId: 1,
      title: "Test Dashboard",
      ...overrides,
    }),
  );
}

function readSession(dashboardId = 1) {
  return getLocalSnapshot(DEVICE_ID, dashboardId);
}

function networkError() {
  return new ApiError("Network unavailable", {
    code: API_ERROR.NETWORK,
  });
}

function permanentError() {
  return new ApiError("Invalid request", {
    status: 400,
  });
}

function conflictError() {
  return new ApiError("Revision conflict", {
    status: 409,

    details: {
      code: "SNAPSHOT_REVISION_CONFLICT",
    },
  });
}

function getSessionRow(title) {
  const heading = screen.getByRole("heading", {
    name: title,
    level: 3,
  });

  return within(heading.closest("article"));
}

async function expectMetric(label, value) {
  await waitFor(() => {
    const statistics = screen.getByRole("region", {
      name: "Synchronization statistics",
    });

    const metric = within(statistics).getByText(label, {
      exact: true,
    }).parentElement;

    expect(
      within(metric).getByText(String(value), { exact: true }),
    ).toBeInTheDocument();
  });
}

beforeEach(async () => {
  await clearSnapshotDatabase();
});

afterEach(async () => {
  cleanup();

  await clearSnapshotDatabase();
});

describe("Synchronization Center integration", () => {
  it("displays an empty synchronization queue", async () => {
    renderWithSync(<SyncCenter />);

    expect(
      await screen.findByText("No sessions match this filter."),
    ).toBeInTheDocument();

    await expectMetric("Total sessions", 0);

    await expectMetric("Outstanding", 0);
  });

  it("displays persisted working sessions", async () => {
    await saveSession({
      dashboardId: 1,
      title: "Revenue Dashboard",
    });

    await saveSession({
      dashboardId: 2,
      title: "Analytics Dashboard",
    });

    renderWithSync(<SyncCenter />);

    expect(
      await screen.findByRole("heading", {
        name: "Revenue Dashboard",
      }),
    ).toBeInTheDocument();

    expect(
      await screen.findByRole("heading", {
        name: "Analytics Dashboard",
      }),
    ).toBeInTheDocument();

    expect(
      getSessionRow("Revenue Dashboard").getByText("Pending synchronization"),
    ).toBeInTheDocument();

    await expectMetric("Total sessions", 2);
  });

  it("calculates synchronization statistics from persisted records", async () => {
    const synced = await saveSession({
      dashboardId: 1,
    });

    await saveSession({
      dashboardId: 2,
    });

    const failed = await saveSession({
      dashboardId: 3,
    });

    const conflict = await saveSession({
      dashboardId: 4,
    });

    const retry = await saveSession({
      dashboardId: 5,
    });

    await acknowledgeSnapshot(getSnapshotIdentity(synced));

    await markSnapshotFailed(getSnapshotIdentity(failed), permanentError());

    await markSnapshotConflict(getSnapshotIdentity(conflict), conflictError());

    await scheduleSnapshotRetry(
      getSnapshotIdentity(retry),
      networkError(),
      Date.now() + 60_000,
    );

    renderWithSync(<SyncCenter />);

    await expectMetric("Total sessions", 5);

    await expectMetric("Synchronized", 1);

    await expectMetric("Outstanding", 4);

    await expectMetric("Failed", 1);

    await expectMetric("Conflicts", 1);
  });

  it("filters sessions by synchronization status", async () => {
    const user = userEvent.setup();

    await saveSession({
      dashboardId: 1,
      title: "Pending Dashboard",
    });

    const synced = await saveSession({
      dashboardId: 2,
      title: "Synced Dashboard",
    });

    await acknowledgeSnapshot(getSnapshotIdentity(synced));

    renderWithSync(<SyncCenter />);

    await screen.findByRole("heading", {
      name: "Pending Dashboard",
    });

    const filter = screen.getByRole("combobox", {
      name: "Filter synchronization sessions",
    });

    await user.selectOptions(filter, SYNC_STATUS.SYNCED);

    expect(
      screen.getByRole("heading", {
        name: "Synced Dashboard",
      }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", {
        name: "Pending Dashboard",
      }),
    ).not.toBeInTheDocument();

    await user.selectOptions(filter, SYNC_STATUS.FAILED);

    expect(
      screen.getByText("No sessions match this filter."),
    ).toBeInTheDocument();

    await user.selectOptions(filter, "all");

    expect(
      screen.getByRole("heading", {
        name: "Pending Dashboard",
      }),
    ).toBeInTheDocument();
  });

  it("reactively displays newly captured snapshots", async () => {
    renderWithSync(<SyncCenter />);

    await screen.findByText("No sessions match this filter.");

    await act(async () => {
      await saveSession({
        title: "Newly Captured Dashboard",
      });
    });

    expect(
      await screen.findByRole("heading", {
        name: "Newly Captured Dashboard",
      }),
    ).toBeInTheDocument();

    await expectMetric("Total sessions", 1);

    await expectMetric("Outstanding", 1);
  });

  it("reactively updates status and metrics after acknowledgement", async () => {
    const record = await saveSession();

    renderWithSync(<SyncCenter />);

    await screen.findByRole("heading", {
      name: "Test Dashboard",
    });

    expect(
      getSessionRow("Test Dashboard").getByText("Pending synchronization"),
    ).toBeInTheDocument();

    await act(async () => {
      await acknowledgeSnapshot(getSnapshotIdentity(record));
    });

    await waitFor(() => {
      expect(
        getSessionRow("Test Dashboard").getByText("Synchronized"),
      ).toBeInTheDocument();
    });

    await expectMetric("Synchronized", 1);

    await expectMetric("Outstanding", 0);

    expect(
      getSessionRow("Test Dashboard").queryByRole("button", {
        name: "Retry",
      }),
    ).not.toBeInTheDocument();
  });

  it("displays failure and conflict information", async () => {
    const failed = await saveSession({
      dashboardId: 1,
      title: "Failed Dashboard",
    });

    const conflict = await saveSession({
      dashboardId: 2,
      title: "Conflicting Dashboard",
    });

    await markSnapshotFailed(getSnapshotIdentity(failed), permanentError());

    await markSnapshotConflict(getSnapshotIdentity(conflict), conflictError());

    renderWithSync(<SyncCenter />);

    await screen.findByRole("heading", {
      name: "Failed Dashboard",
    });

    const failedRow = getSessionRow("Failed Dashboard");

    expect(failedRow.getByText("Synchronization failed")).toBeInTheDocument();

    expect(failedRow.getByText("Invalid request")).toBeInTheDocument();

    expect(failedRow.getByText("Failed attempts: 1")).toBeInTheDocument();

    expect(
      failedRow.getByRole("button", {
        name: "Retry",
      }),
    ).toBeEnabled();

    const conflictRow = getSessionRow("Conflicting Dashboard");

    expect(conflictRow.getByText("Conflict detected")).toBeInTheDocument();

    expect(
      conflictRow.queryByRole("button", {
        name: "Retry",
      }),
    ).not.toBeInTheDocument();
  });

  it("manually retries a failed snapshot and notifies the engine", async () => {
    const user = userEvent.setup();

    const record = await saveSession();

    await markSnapshotFailed(getSnapshotIdentity(record), permanentError());

    const { engine } = renderWithSync(<SyncCenter />);

    await screen.findByRole("heading", {
      name: "Test Dashboard",
    });

    await user.click(
      getSessionRow("Test Dashboard").getByRole("button", {
        name: "Retry",
      }),
    );

    await waitFor(async () => {
      expect(await readSession()).toMatchObject({
        revision: record.revision,

        syncStatus: SYNC_STATUS.PENDING,

        attemptCount: 0,

        nextRetryAt: 0,

        lastError: null,
      });
    });

    expect(engine.notifyQueueChanged).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(
        getSessionRow("Test Dashboard").getByText("Pending synchronization"),
      ).toBeInTheDocument();
    });
  });

  it("invokes the engine when Synchronize now is clicked", async () => {
    const user = userEvent.setup();

    const { engine } = renderWithSync(<SyncCenter />);

    const button = screen.getByRole("button", {
      name: "Synchronize now",
    });

    await waitFor(() => {
      expect(button).toBeEnabled();
    });

    await user.click(button);

    expect(engine.flush).toHaveBeenCalledTimes(1);
  });

  it("disables synchronization while offline and enables it on reconnect", async () => {
    const mock = createMockSyncEngine({
      online: false,
    });

    renderWithSync(<SyncCenter />, { mock });

    const button = screen.getByRole("button", {
      name: "Synchronize now",
    });

    expect(button).toBeDisabled();

    expect(screen.getByText("Network: Offline")).toBeInTheDocument();

    act(() => {
      mock.updateState({
        online: true,

        status: ENGINE_STATUS.IDLE,
      });
    });

    expect(button).toBeEnabled();

    expect(screen.getByText("Network: Online")).toBeInTheDocument();
  });

  it("displays synchronization action errors", async () => {
    const user = userEvent.setup();

    const mock = createMockSyncEngine();

    mock.engine.flush.mockRejectedValueOnce(
      new Error("Synchronization unavailable"),
    );

    renderWithSync(<SyncCenter />, { mock });

    await user.click(
      screen.getByRole("button", {
        name: "Synchronize now",
      }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Synchronization unavailable",
    );

    expect(
      screen.getByRole("button", {
        name: "Synchronize now",
      }),
    ).toBeEnabled();
  });

  it("prevents duplicate synchronization actions while busy", async () => {
    const user = userEvent.setup();

    const completion = createDeferred();

    const mock = createMockSyncEngine();

    mock.engine.flush.mockReturnValue(completion.promise);

    await saveSession();

    renderWithSync(<SyncCenter />, { mock });

    await screen.findByRole("heading", {
      name: "Test Dashboard",
    });

    try {
      await user.click(
        screen.getByRole("button", {
          name: "Synchronize now",
        }),
      );

      const busyButton = screen.getByRole("button", {
        name: "Synchronizing...",
      });

      expect(busyButton).toBeDisabled();

      expect(
        getSessionRow("Test Dashboard").getByRole("button", {
          name: "Please wait...",
        }),
      ).toBeDisabled();

      await user.click(busyButton);

      expect(mock.engine.flush).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        completion.resolve();
      });
    }

    expect(
      await screen.findByRole("button", {
        name: "Synchronize now",
      }),
    ).toBeEnabled();
  });
});
