import { getLocalSnapshot } from "../storage/snapshotStorage.js";

import {
  getSnapshotIdentity,
  matchesSnapshotIdentity,
} from "../storage/snapshotIdentity.js";

import {
  acknowledgeSnapshot,
  scheduleSnapshotRetry,
  markSnapshotFailed,
  markSnapshotConflict,
} from "../storage/syncQueue.js";

import { SYNC_STATUS } from "../storage/syncStatus.js";

import { RETRY_ACTION } from "./retryConfig.js";

import { getRetryDecision } from "./retryPolicy.js";

import { uploadSnapshot } from "./snapshotTransport.js";

import { SYNC_RESULT } from "./syncResult.js";

function isEligible(record, now) {
  return (
    (record.syncStatus === SYNC_STATUS.PENDING ||
      record.syncStatus === SYNC_STATUS.RETRY_WAIT) &&
    record.nextRetryAt <= now
  );
}

function createResult(identity, outcome, details = {}) {
  return {
    ...identity,
    outcome,
    ...details,
  };
}

async function persistFailure(identity, error, decision, now) {
  let updated;
  let outcome;

  switch (decision.action) {
    case RETRY_ACTION.RETRY:
      updated = await scheduleSnapshotRetry(
        identity,
        error,
        decision.nextRetryAt,
        now,
      );

      outcome = SYNC_RESULT.RETRY_SCHEDULED;
      break;

    case RETRY_ACTION.CONFLICT:
      updated = await markSnapshotConflict(identity, error, now);

      outcome = SYNC_RESULT.CONFLICT;
      break;

    case RETRY_ACTION.FAIL:
      updated = await markSnapshotFailed(identity, error, now);

      outcome = SYNC_RESULT.FAILED;
      break;

    case RETRY_ACTION.DEFER:
      return createResult(identity, SYNC_RESULT.DEFERRED, { decision });

    default:
      throw new Error(`Unsupported retry action: ${decision.action}`);
  }

  return createResult(identity, updated ? outcome : SYNC_RESULT.SUPERSEDED, {
    decision,
  });
}

export async function processSnapshot(
  record,
  {
    signal,
    transport = uploadSnapshot,
    clock = Date.now,
    random = Math.random,
    isOnline = () => navigator.onLine,
  } = {},
) {
  const identity = getSnapshotIdentity(record);

  if (signal?.aborted || !isOnline()) {
    return createResult(identity, SYNC_RESULT.DEFERRED);
  }

  const current = await getLocalSnapshot(
    identity.deviceId,
    identity.dashboardId,
  );

  if (!matchesSnapshotIdentity(current, identity)) {
    return createResult(identity, SYNC_RESULT.SUPERSEDED);
  }

  if (!isEligible(current, clock())) {
    return createResult(identity, SYNC_RESULT.SKIPPED);
  }

  if (signal?.aborted || !isOnline()) {
    return createResult(identity, SYNC_RESULT.DEFERRED);
  }

  let response;

  try {
    response = await transport(current, { signal });
  } catch (error) {
    if (signal?.aborted || !isOnline()) {
      return createResult(identity, SYNC_RESULT.DEFERRED);
    }

    const now = clock();

    const decision = getRetryDecision(error, {
      attemptCount: current.attemptCount ?? 0,
      now,
      random,
    });

    return persistFailure(identity, error, decision, now);
  }

  const acknowledged = await acknowledgeSnapshot(identity, clock());

  return createResult(
    identity,
    acknowledged ? SYNC_RESULT.SYNCED : SYNC_RESULT.SUPERSEDED,
    { response },
  );
}
