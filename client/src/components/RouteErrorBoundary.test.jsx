// @vitest-environment jsdom
import "../test/reactSetup.js";
import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import RouteErrorBoundary from "./RouteErrorBoundary.jsx";

function BrokenPage() { throw new Error("Test render failure"); }

it("renders healthy content", () => {
  render(<RouteErrorBoundary><p>Workspace ready</p></RouteErrorBoundary>);
  expect(screen.getByText("Workspace ready")).toBeInTheDocument();
});

it("contains a page failure and offers a recovery action", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const onHome = vi.fn();
  render(<RouteErrorBoundary onHome={onHome}><BrokenPage /></RouteErrorBoundary>);
  expect(screen.getByRole("alert")).toHaveTextContent("This page could not load");
  fireEvent.click(screen.getByRole("button", { name: "Return to workspace" }));
  expect(onHome).toHaveBeenCalledOnce();
});
