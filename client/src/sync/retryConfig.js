export const RETRY_CONFIG = Object.freeze({
  BASE_DELAY_MS: 1000,

  MAX_DELAY_MS: 60_000,

  MAX_ATTEMPTS: 8,

  JITTER_RATIO: 0.25,
});

export const RETRY_ACTION = Object.freeze({
  RETRY: "retry",
  FAIL: "fail",
  CONFLICT: "conflict",
  DEFER: "defer",
});

export const RETRY_REASON = Object.freeze({
  NETWORK: "network_error",
  TIMEOUT: "request_timeout",
  RATE_LIMIT: "rate_limited",
  SERVER_ERROR: "server_error",
  CONFLICT: "revision_conflict",
  CANCELLED: "request_cancelled",
  CLIENT_ERROR: "client_error",
  AUTHORIZATION: "authorization_error",
  INVALID_RESPONSE: "invalid_response",
  MAX_ATTEMPTS: "max_attempts_reached",
  UNKNOWN: "unknown_error",
});
