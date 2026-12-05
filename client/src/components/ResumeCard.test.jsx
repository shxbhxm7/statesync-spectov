// @vitest-environment jsdom

import "../test/reactSetup.js";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { act, cleanup, render, screen, waitFor } from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

import ResumeCard from "./ResumeCard.jsx";

import { useLatestLocalSession } from "../hooks/useLatestLocalSession.js";

import { getDeviceId } from "../state/deviceId.js";

import { makeSnapshot } from "../test/snapshotFixture.js";

import { clearSnapshotDatabase } from "../test/clearSnapshotDatabase.js";

import {
  saveLocalSnapshot,
  deleteLocalSnapshot,
} from "../storage/snapshotStorage.js";

import { acknowledgeSnapshot } from "../storage/syncQueue.js";

import { getSnapshotIdentity } from "../storage/snapshotIdentity.js";

function ReactiveResumeCard() {
  const { session, loading, error } = useLatestLocalSession();

  if (loading) {
    return <p>Loading local session...</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return <ResumeCard session={session} />;
}

function EditorRouteProbe() {
  const location = useLocation();

  return <p data-testid="editor-route">{location.pathname}</p>;
}

function renderResumeCard() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<ReactiveResumeCard />} />

        <Route path="/editor/:dashboardId" element={<EditorRouteProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

async function saveSession({
  document = {},
  workflow = {},
  ui = {},
  ...overrides
} = {}) {
  const snapshot = makeSnapshot({
    deviceId: getDeviceId(),

    dashboardId: 1,

    title: "Resumable Dashboard",

    ...overrides,
  });

  return saveLocalSnapshot({
    ...snapshot,

    state: {
      ...snapshot.state,

      document: {
        ...snapshot.state.document,

        ...document,
      },

      workflow: {
        ...snapshot.state.workflow,

        ...workflow,
      },

      ui: {
        ...snapshot.state.ui,

        ...ui,
      },
    },
  });
}

function getCapturedValue(label) {
  return screen.getByText(label, {
    selector: "dt",
    exact: true,
  }).nextElementSibling;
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

describe("Reactive ResumeCard integration", () => {
  it("displays an empty state when no local session exists", async () => {
    renderResumeCard();

    expect(
      await screen.findByText(/No captured sessions yet/),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Resume",
      }),
    ).not.toBeInTheDocument();
  });

  it("displays the latest valid working session", async () => {
    await saveSession({
      title: "Resumable Dashboard",
    });

    renderResumeCard();

    expect(
      await screen.findByRole("heading", {
        name: "Resumable Dashboard",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Resume",
      }),
    ).toBeEnabled();

    expect(getCapturedValue("Synchronization")).toHaveTextContent(
      "Pending synchronization",
    );
  });

  it("displays preserved unsaved changes", async () => {
    await saveSession({
      document: {
        unsavedChanges: 4,
      },
    });

    renderResumeCard();

    await screen.findByRole("heading", {
      name: "Resumable Dashboard",
    });

    expect(screen.getByText(/with 4 unsaved changes/)).toBeInTheDocument();

    expect(getCapturedValue("Unsaved changes")).toHaveTextContent(/^4$/);
  });

  it("displays captured workflow, selected widget and scroll position", async () => {
    await saveSession({
      document: {
        widgets: [
          {
            id: "revenue-widget",

            type: "bar",

            title: "Revenue Chart",
          },
        ],
      },

      workflow: {
        step: 2,
      },

      ui: {
        selectedWidgetId: "revenue-widget",

        scrollPosition: 450,
      },
    });

    renderResumeCard();

    await screen.findByRole("heading", {
      name: "Resumable Dashboard",
    });

    expect(screen.getByText(/step 3 of 4 \(Configure\)/)).toBeInTheDocument();

    expect(getCapturedValue("Selected")).toHaveTextContent("Revenue Chart");

    expect(getCapturedValue("Scroll position")).toHaveTextContent("450 px");

    expect(getCapturedValue("Widgets")).toHaveTextContent(/^1$/);
  });

  it("reactively updates synchronization status after acknowledgement", async () => {
    const record = await saveSession();

    renderResumeCard();

    await screen.findByRole("heading", {
      name: "Resumable Dashboard",
    });

    expect(getCapturedValue("Synchronization")).toHaveTextContent(
      "Pending synchronization",
    );

    await act(async () => {
      await acknowledgeSnapshot(getSnapshotIdentity(record));
    });

    await waitFor(() => {
      expect(getCapturedValue("Synchronization")).toHaveTextContent(
        /^Synchronized$/,
      );
    });
  });

  it("reactively displays newer captured working state", async () => {
    await saveSession({
      title: "Original Dashboard",
    });

    renderResumeCard();

    await screen.findByRole("heading", {
      name: "Original Dashboard",
    });

    await act(async () => {
      await saveSession({
        title: "Updated Dashboard",

        document: {
          unsavedChanges: 7,
        },

        workflow: {
          step: 1,
        },
      });
    });

    expect(
      await screen.findByRole("heading", {
        name: "Updated Dashboard",
      }),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("heading", {
        name: "Original Dashboard",
      }),
    ).not.toBeInTheDocument();

    expect(getCapturedValue("Unsaved changes")).toHaveTextContent(/^7$/);
  });

  it("reactively returns to the empty state after session deletion", async () => {
    const record = await saveSession();

    renderResumeCard();

    await screen.findByRole("heading", {
      name: "Resumable Dashboard",
    });

    await act(async () => {
      await deleteLocalSnapshot(record.deviceId, record.dashboardId);
    });

    expect(
      await screen.findByText(/No captured sessions yet/),
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Resume",
      }),
    ).not.toBeInTheDocument();
  });

  it("navigates to the captured dashboard when Resume is clicked", async () => {
    const user = userEvent.setup();

    await saveSession({
      dashboardId: 42,
    });

    renderResumeCard();

    const button = await screen.findByRole("button", {
      name: "Resume",
    });

    await user.click(button);

    expect(await screen.findByTestId("editor-route")).toHaveTextContent(
      "/editor/42",
    );
  });
});
