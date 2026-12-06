import { workspace } from "../state/workspaceScope.js";
import { ApiError, API_ERROR } from "../errors/ApiError.js";

const API_BASE_URL = "/api";

export const DEFAULT_TIMEOUT_MS = 10000;

function parseRetryAfter(value) {
  if (!value) return null;

  const seconds = Number(value);

  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp)
    ? Math.max(0, timestamp - Date.now())
    : null;
}

function parseResponseBody(text) {
  if (!text) {
    return { data: null, valid: true };
  }

  try {
    return {
      data: JSON.parse(text),
      valid: true,
    };
  } catch {
    return {
      data: null,
      valid: false,
    };
  }
}

export async function request(
  path,
  { timeoutMs = DEFAULT_TIMEOUT_MS, signal, headers, ...options } = {},
) {
  const controller = new AbortController();

  let timedOut = false;

  function handleAbort() {
    controller.abort(signal?.reason);
  }

  if (signal?.aborted) {
    handleAbort();
  } else {
    signal?.addEventListener("abort", handleAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    if (!controller.signal.aborted) {
      timedOut = true;
      controller.abort();
    }
  }, timeoutMs);

  try {
    const requestHeaders = new Headers(headers);

    requestHeaders.set("Accept", "application/json");
    requestHeaders.set("X-StateSync-Workspace", workspace.id);

    if (
      typeof options.body === "string" &&
      !requestHeaders.has("Content-Type")
    ) {
      requestHeaders.set("Content-Type", "application/json");
    }

    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: requestHeaders,
      signal: controller.signal,
    });

    const text = await response.text();

    const { data, valid } = parseResponseBody(text);

    if (!response.ok) {
      throw new ApiError(
        data?.error || `Request failed with status ${response.status}`,
        {
          code: API_ERROR.HTTP,
          status: response.status,
          details: data?.details ?? data,
          retryAfterMs: parseRetryAfter(response.headers.get("Retry-After")),
        },
      );
    }

    if (!valid) {
      throw new ApiError("Server returned an invalid JSON response", {
        code: API_ERROR.INVALID_RESPONSE,
        status: response.status,
      });
    }

    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (timedOut) {
      throw new ApiError("Request timed out", {
        code: API_ERROR.TIMEOUT,
        cause: error,
      });
    }

    if (controller.signal.aborted) {
      throw new ApiError("Request was cancelled", {
        code: API_ERROR.ABORTED,
        cause: error,
      });
    }

    throw new ApiError("Unable to reach the server", {
      code: API_ERROR.NETWORK,
      cause: error,
    });
  } finally {
    clearTimeout(timeoutId);

    signal?.removeEventListener("abort", handleAbort);
  }
}
