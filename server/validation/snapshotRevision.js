export const LEGACY_SNAPSHOT_REVISION = 0;

export const MAX_SNAPSHOT_REVISION = 2_147_483_647;

export function isValidSnapshotRevision(revision) {
  return (
    Number.isInteger(revision) &&
    revision >= 1 &&
    revision <= MAX_SNAPSHOT_REVISION
  );
}
