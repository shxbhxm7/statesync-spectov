import { describe, it, expect } from "vitest";
import { pageTitle } from "./pageTitle.js";
describe("page titles", () => {
  it.each([["/", "Workspace"], ["/editor/42", "Dashboard editor"], ["/devices", "Devices"], ["/settings", "Settings"], ["/unknown", "Workspace"], ["constructor", "Workspace"]])("labels %s", (path, title) => expect(pageTitle(path)).toBe(`${title} | StateSync`));
});
