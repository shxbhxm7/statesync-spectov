import { API_ERROR } from "../errors/ApiError.js";

import { RETRY_ACTION, RETRY_REASON } from "./retryConfig.js";

function decision(action, reason) {
  return { action, reason };
}

export function classifySyncError(error) {
  const code = error?.code;
  const status = error?.status;

  if (code === API_ERROR.ABORTED || error?.name === "AbortError") {
    return decision(RETRY_ACTION.DEFER, RETRY_REASON.CANCELLED);
  }

  if (code === API_ERROR.NETWORK) {
    return decision(RETRY_ACTION.RETRY, RETRY_REASON.NETWORK);
  }

  if (code === API_ERROR.TIMEOUT || status === 408) {
    return decision(RETRY_ACTION.RETRY, RETRY_REASON.TIMEOUT);
  }

  if (status === 409 && error?.details?.code === "SNAPSHOT_REVISION_CONFLICT") {
    return decision(RETRY_ACTION.CONFLICT, RETRY_REASON.CONFLICT);
  }

  if (status === 429) {
    return decision(RETRY_ACTION.RETRY, RETRY_REASON.RATE_LIMIT);
  }

  if (status === 401 || status === 403) {
    return decision(RETRY_ACTION.FAIL, RETRY_REASON.AUTHORIZATION);
  }

  if (
    Number.isInteger(status) &&
    status >= 500 &&
    status <= 599 &&
    status !== 501 &&
    status !== 505
  ) {
    return decision(RETRY_ACTION.RETRY, RETRY_REASON.SERVER_ERROR);
  }

  if (code === API_ERROR.INVALID_RESPONSE) {
    return decision(RETRY_ACTION.FAIL, RETRY_REASON.INVALID_RESPONSE);
  }

  if (Number.isInteger(status) && status >= 400 && status <= 499) {
    return decision(RETRY_ACTION.FAIL, RETRY_REASON.CLIENT_ERROR);
  }

  return decision(RETRY_ACTION.FAIL, RETRY_REASON.UNKNOWN);
}
