const buckets = new Map<string, Map<string, unknown>>();

/**
 * Keeps the last value a screen successfully loaded, keyed by id.
 * A later visit that is still loading can paint that value instead of an empty frame.
 * `null` means the record is gone and is not kept.
 */
export function keepLast<T>(bucket: string, key: string | undefined, next: T | null | undefined): T | null | undefined {
  if (!key) return next;
  let group = buckets.get(bucket);
  if (!group) {
    group = new Map();
    buckets.set(bucket, group);
  }
  if (next != null) group.set(key, next);
  if (next !== undefined) return next;
  return group.get(key) as T | undefined;
}
