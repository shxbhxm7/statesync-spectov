import { RETRY_CONFIG } from "./retryConfig.js";

export function calculateRetryDelay(
  failureCount,
  {
    baseDelayMs = RETRY_CONFIG.BASE_DELAY_MS,
    maxDelayMs = RETRY_CONFIG.MAX_DELAY_MS,
    jitterRatio = RETRY_CONFIG.JITTER_RATIO,
    retryAfterMs = null,
    random = Math.random,
  } = {},
) {
  if (!Number.isSafeInteger(failureCount) || failureCount < 1) {
    throw new RangeError("Failure count must be a positive integer");
  }

  if (
    !Number.isSafeInteger(baseDelayMs) ||
    !Number.isSafeInteger(maxDelayMs) ||
    baseDelayMs < 1 ||
    maxDelayMs < baseDelayMs
  ) {
    throw new RangeError("Invalid retry delay configuration");
  }

  if (!Number.isFinite(jitterRatio) || jitterRatio < 0 || jitterRatio > 1) {
    throw new RangeError("Jitter ratio must be between 0 and 1");
  }

  const sample = random();

  if (!Number.isFinite(sample) || sample < 0 || sample > 1) {
    throw new RangeError("Random sample must be between 0 and 1");
  }

  const exponent = Math.min(failureCount - 1, 52);

  const exponentialDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** exponent);

  const jitterMultiplier = 1 - jitterRatio + sample * jitterRatio;

  const jitteredDelay = Math.max(
    1,
    Math.floor(exponentialDelay * jitterMultiplier),
  );

  const serverDelay =
    Number.isSafeInteger(retryAfterMs) && retryAfterMs >= 0 ? retryAfterMs : 0;

  return Math.max(jitteredDelay, serverDelay);
}
