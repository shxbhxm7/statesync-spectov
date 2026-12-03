export function serializeSyncError(error, now = Date.now()) {
  return {
    name: error?.name ?? "Error",

    message:
      typeof error?.message === "string"
        ? error.message
        : String(error ?? "Unknown error"),

    code: typeof error?.code === "string" ? error.code : null,

    status: Number.isInteger(error?.status) ? error.status : null,

    serverCode:
      typeof error?.details?.code === "string" ? error.details.code : null,

    retryAfterMs:
      Number.isFinite(error?.retryAfterMs) && error.retryAfterMs >= 0
        ? error.retryAfterMs
        : null,

    occurredAt: now,
  };
}
