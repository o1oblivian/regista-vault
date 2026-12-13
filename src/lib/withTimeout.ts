import { errorMessage } from './errorMessage';

/**
 * Bridge safety. Every native bridge call (SQLite, camera, file system, ...)
 * must go through `withTimeout` or `safeNative` so a stalled native module can
 * never leave a promise pending forever.
 *
 * Note: a timeout rejects the JS promise; it cannot cancel the native work.
 */

/** Hard ceiling for any native bridge call. */
export const MAX_NATIVE_TIMEOUT_MS = 15_000;

export class NativeTimeoutError extends Error {
  readonly label: string;
  readonly timeoutMs: number;

  constructor(label: string, timeoutMs: number) {
    super(`Native call "${label}" timed out after ${timeoutMs}ms`);
    this.name = 'NativeTimeoutError';
    this.label = label;
    this.timeoutMs = timeoutMs;
  }
}

/** Plain-JSON result: safe to serialize, store, or pass across the bridge. */
export type NativeResult<T> = { ok: true; data: T } | { ok: false; error: string; timedOut: boolean };

function clampTimeout(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return MAX_NATIVE_TIMEOUT_MS;
  return Math.min(ms, MAX_NATIVE_TIMEOUT_MS);
}

/**
 * Races a native call against a timer (capped at 15s). Accepts a thunk so
 * synchronous throws are converted into rejections as well.
 */
export function withTimeout<T>(
  task: () => Promise<T>,
  label: string,
  timeoutMs: number = MAX_NATIVE_TIMEOUT_MS
): Promise<T> {
  const ms = clampTimeout(timeoutMs);

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new NativeTimeoutError(label, ms)), ms);

    let pending: Promise<T>;
    try {
      pending = task();
    } catch (error) {
      clearTimeout(timer);
      reject(error);
      return;
    }

    pending.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/** Like `withTimeout`, but never rejects: resolves with a plain `NativeResult`. */
export async function safeNative<T>(
  task: () => Promise<T>,
  label: string,
  timeoutMs: number = MAX_NATIVE_TIMEOUT_MS
): Promise<NativeResult<T>> {
  try {
    return { ok: true, data: await withTimeout(task, label, timeoutMs) };
  } catch (error) {
    return {
      ok: false,
      error: errorMessage(error),
      timedOut: error instanceof NativeTimeoutError,
    };
  }
}
