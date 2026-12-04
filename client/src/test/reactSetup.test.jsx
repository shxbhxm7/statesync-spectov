// @vitest-environment jsdom

import "./reactSetup.js";

import { useState } from "react";

import { describe, expect, it, vi } from "vitest";

import { render, screen } from "@testing-library/react";

import userEvent from "@testing-library/user-event";

import { createDeferred } from "./deferred.js";

import { createMockConnectivity } from "./mockConnectivity.js";

function TestCounter() {
  const [count, setCount] = useState(0);

  return (
    <button type="button" onClick={() => setCount((previous) => previous + 1)}>
      Count: {count}
    </button>
  );
}

describe("React testing infrastructure", () => {
  it("renders a React component", () => {
    render(<TestCounter />);

    expect(
      screen.getByRole("button", {
        name: "Count: 0",
      }),
    ).toBeInTheDocument();
  });

  it("supports realistic user interactions", async () => {
    const user = userEvent.setup();

    render(<TestCounter />);

    await user.click(screen.getByRole("button"));

    expect(screen.getByRole("button")).toHaveTextContent("Count: 1");
  });

  it("cleans up rendered components between tests", () => {
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("supports deferred promise resolution", async () => {
    const deferred = createDeferred();

    deferred.resolve("completed");

    await expect(deferred.promise).resolves.toBe("completed");
  });

  it("supports deferred promise rejection", async () => {
    const deferred = createDeferred();

    const assertion = expect(deferred.promise).rejects.toThrow("Upload failed");

    deferred.reject(new Error("Upload failed"));

    await assertion;
  });

  it("supports initial offline connectivity", () => {
    const connectivity = createMockConnectivity({
      initialOnline: false,
    });

    expect(connectivity.isOnline()).toBe(false);

    expect(navigator.onLine).toBe(false);
  });

  it("dispatches an offline event", () => {
    const target = new EventTarget();

    const connectivity = createMockConnectivity({
      eventTarget: target,
    });

    const listener = vi.fn();

    target.addEventListener("offline", listener);

    connectivity.goOffline();

    expect(navigator.onLine).toBe(false);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("dispatches an online event", () => {
    const target = new EventTarget();

    const connectivity = createMockConnectivity({
      initialOnline: false,
      eventTarget: target,
    });

    const listener = vi.fn();

    target.addEventListener("online", listener);

    connectivity.goOnline();

    expect(navigator.onLine).toBe(true);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not dispatch duplicate connectivity events", () => {
    const target = new EventTarget();

    const connectivity = createMockConnectivity({
      eventTarget: target,
    });

    const listener = vi.fn();

    target.addEventListener("offline", listener);

    connectivity.goOffline();
    connectivity.goOffline();
    connectivity.goOffline();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("restores the original browser connectivity getter", () => {
    const originalOnline = navigator.onLine;

    const connectivity = createMockConnectivity({
      initialOnline: !originalOnline,
    });

    expect(navigator.onLine).toBe(!originalOnline);

    connectivity.restore();

    expect(navigator.onLine).toBe(originalOnline);
  });
});
