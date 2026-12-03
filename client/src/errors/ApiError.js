export const API_ERROR = Object.freeze({
  HTTP: "HTTP_ERROR",
  NETWORK: "NETWORK_ERROR",
  TIMEOUT: "REQUEST_TIMEOUT",
  ABORTED: "REQUEST_ABORTED",
  INVALID_RESPONSE: "INVALID_RESPONSE",
});

export class ApiError extends Error {
  constructor(
    message,
    {
      code = API_ERROR.HTTP,
      status = null,
      details = null,
      retryAfterMs = null,
      cause,
    } = {},
  ) {
    super(message, { cause });

    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
    this.retryAfterMs = retryAfterMs;
  }
}
