export interface RetryOptions {
  /** Total tries, including the first. */
  attempts: number;
  /** Wait before the second try; it grows by `backoff` each time. */
  delayMs: number;
  /** Multiplier applied to the wait after each failed try. */
  backoff?: number;
  /** Only errors for which this returns true are retried; anything else is thrown at once. */
  shouldRetry: (error: unknown) => boolean;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs `task`, retrying while `shouldRetry` accepts the failure. The last error is rethrown unchanged. */
export async function retry<T>(task: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { attempts, delayMs, backoff = 2, shouldRetry } = options;
  let wait = delayMs;

  for (let attempt = 1; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= attempts || !shouldRetry(error)) throw error;
      await sleep(wait);
      wait *= backoff;
    }
  }
}
