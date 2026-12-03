import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import { request } from "./httpClient.js";

import { ApiError, API_ERROR } from "../errors/ApiError.js";

describe("HTTP client", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function mockJson(data, status = 200, headers = {}) {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify(data), {
        status,
        headers: {
          "Content-Type": "application/json",
          ...headers,
        },
      }),
    );
  }

  function mockPendingRequest() {
    fetchMock.mockImplementation(
      (_, { signal }) =>
        new Promise((resolve, reject) => {
          function abort() {
            reject(new DOMException("Request aborted", "AbortError"));
          }

          if (signal.aborted) {
            abort();
          } else {
            signal.addEventListener("abort", abort, { once: true });
          }
        }),
    );
  }

  it("returns parsed JSON from a successful request", async () => {
    mockJson({ ok: true });

    await expect(request("/health")).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledWith("/api/health", expect.any(Object));
  });

  it("sets JSON content type for JSON request bodies", async () => {
    mockJson({ id: 1 }, 201);

    await request("/dashboards", {
      method: "POST",
      body: JSON.stringify({ title: "Sales" }),
    });

    const [, options] = fetchMock.mock.calls[0];

    expect(options.method).toBe("POST");

    expect(options.headers.get("Content-Type")).toBe("application/json");
  });

  it("preserves custom request headers", async () => {
    mockJson({ ok: true });

    await request("/health", {
      headers: {
        "X-Request-ID": "test-request",
      },
    });

    const [, options] = fetchMock.mock.calls[0];

    expect(options.headers.get("X-Request-ID")).toBe("test-request");
  });

  it.each([400, 404, 409, 500, 503])(
    "preserves HTTP status %i",
    async (status) => {
      mockJson({ error: "Test error" }, status);

      await expect(request("/state")).rejects.toMatchObject({
        name: "ApiError",
        code: API_ERROR.HTTP,
        status,
        message: "Test error",
      });
    },
  );

  it("preserves backend validation details", async () => {
    const details = [
      {
        path: ["dashboardId"],
        message: "Invalid dashboard ID",
      },
    ];

    mockJson(
      {
        error: "Invalid snapshot",
        details,
      },
      400,
    );

    await expect(request("/state")).rejects.toMatchObject({
      status: 400,
      details,
    });
  });

  it("handles non-JSON server errors", async () => {
    fetchMock.mockResolvedValue(
      new Response("Bad Gateway", {
        status: 502,
      }),
    );

    await expect(request("/state")).rejects.toMatchObject({
      code: API_ERROR.HTTP,
      status: 502,
    });
  });

  it("rejects invalid successful responses", async () => {
    fetchMock.mockResolvedValue(
      new Response("Invalid JSON", {
        status: 200,
      }),
    );

    await expect(request("/state")).rejects.toMatchObject({
      code: API_ERROR.INVALID_RESPONSE,
    });
  });

  it("supports empty responses", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(request("/state")).resolves.toBeNull();
  });

  it("classifies network failures", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(request("/state")).rejects.toMatchObject({
      name: "ApiError",
      code: API_ERROR.NETWORK,
      status: null,
    });
  });

  it("aborts requests that exceed the timeout", async () => {
    vi.useFakeTimers();

    mockPendingRequest();

    const result = request("/state", {
      timeoutMs: 1000,
    });

    const assertion = expect(result).rejects.toMatchObject({
      code: API_ERROR.TIMEOUT,
    });

    await vi.advanceTimersByTimeAsync(1000);

    await assertion;
  });

  it("supports external request cancellation", async () => {
    mockPendingRequest();

    const controller = new AbortController();

    const result = request("/state", {
      signal: controller.signal,
    });

    const assertion = expect(result).rejects.toMatchObject({
      code: API_ERROR.ABORTED,
    });

    controller.abort();

    await assertion;
  });

  it("handles an already cancelled request", async () => {
    mockPendingRequest();

    const controller = new AbortController();

    controller.abort();

    await expect(
      request("/state", {
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({
      code: API_ERROR.ABORTED,
    });
  });

  it("extracts Retry-After from rate-limit responses", async () => {
    mockJson({ error: "Too many requests" }, 429, { "Retry-After": "5" });

    await expect(request("/state")).rejects.toMatchObject({
      status: 429,
      retryAfterMs: 5000,
    });
  });

  it("supports HTTP-date Retry-After values", async () => {
    vi.useFakeTimers();

    vi.setSystemTime(new Date("2026-01-01T12:00:00Z"));

    mockJson({ error: "Service unavailable" }, 503, {
      "Retry-After": "Thu, 01 Jan 2026 12:00:10 GMT",
    });

    await expect(request("/state")).rejects.toMatchObject({
      status: 503,
      retryAfterMs: 10000,
    });
  });

  it("clears the timeout after completion", async () => {
    vi.useFakeTimers();

    mockJson({ ok: true });

    await request("/health");

    expect(vi.getTimerCount()).toBe(0);
  });

  it("throws an instance of ApiError", async () => {
    mockJson({ error: "Conflict" }, 409);

    await expect(request("/state")).rejects.toBeInstanceOf(ApiError);
  });
});
