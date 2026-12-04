import { RETRY_CONFIG, RETRY_ACTION, RETRY_REASON } from "./retryConfig.js";

import { classifySyncError } from "./classifySyncError.js";

import { calculateRetryDelay } from "./retryDelay.js";

export function getRetryDecision(
  error,
  {
    attemptCount = 0,
    now = Date.now(),
    maxAttempts = RETRY_CONFIG.MAX_ATTEMPTS,
    random = Math.random,
  } = {},
) {
  if (
    !Number.isSafeInteger(attemptCount) ||
    attemptCount < 0 ||
    attemptCount >= Number.MAX_SAFE_INTEGER
  ) {
    throw new RangeError("Invalid synchronization attempt count");
  }

  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError("Invalid maximum attempt count");
  }

  if (!Number.isSafeInteger(now) || now < 0) {
    throw new RangeError("Invalid retry timestamp");
  }

  const classification = classifySyncError(error);

  const baseDecision = {
    action: classification.action,
    reason: classification.reason,
    delayMs: null,
    nextRetryAt: null,
    attemptCount,
  };

  // Cancellation does not consume the retry budget.
  if (classification.action === RETRY_ACTION.DEFER) {
    return baseDecision;
  }

  const failureCount = attemptCount + 1;

  baseDecision.attemptCount = failureCount;

  if (classification.action !== RETRY_ACTION.RETRY) {
    return baseDecision;
  }

  if (failureCount >= maxAttempts) {
    return {
      ...baseDecision,
      action: RETRY_ACTION.FAIL,
      reason: RETRY_REASON.MAX_ATTEMPTS,
      originalReason: classification.reason,
    };
  }

  const delayMs = calculateRetryDelay(failureCount, {
    retryAfterMs: error?.retryAfterMs,
    random,
  });

  const nextRetryAt = now + delayMs;

  if (!Number.isSafeInteger(nextRetryAt)) {
    throw new RangeError("Retry timestamp exceeds supported range");
  }

  return {
    ...baseDecision,
    delayMs,
    nextRetryAt,
  };
}
