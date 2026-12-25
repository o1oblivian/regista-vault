/** How long the app may sit in the background before the Vault asks for Face ID or a fingerprint again. */
export const RELOCK_AFTER_MS = 60_000;

/**
 * True when the Vault should lock again. `backgroundedAt` is when the app left the foreground (null if it has not).
 * A quick switch to a receipt photo or a message stays open; a phone put down for a minute does not.
 */
export function shouldRelock(backgroundedAt: number | null, now: number, graceMs = RELOCK_AFTER_MS): boolean {
  if (backgroundedAt === null) return false;
  return now - backgroundedAt >= graceMs;
}
