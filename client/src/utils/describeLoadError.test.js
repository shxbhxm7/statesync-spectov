import { describe, expect, it } from "vitest";
import { describeLoadError } from "./describeLoadError.js";
import { API_ERROR } from "../errors/ApiError.js";

describe("describeLoadError", () => {
  it.each([{code: API_ERROR.NETWORK}, {code: API_ERROR.TIMEOUT}, {status: 503}])("explains unavailable server: %j", error => {
    expect(describeLoadError(error)).toContain("Captured local sessions");
  });
  it("preserves a specific client error", () => {
    expect(describeLoadError({status: 404, message: "Dashboard not found"})).toBe("Dashboard not found");
  });
  it("handles missing errors", () => expect(describeLoadError(null)).toContain("retry"));
});
