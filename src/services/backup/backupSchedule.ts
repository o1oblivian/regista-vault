/** Wait after the last edit before uploading, so a burst of saves is one backup. */
export const BACKUP_DEBOUNCE_MS = 8_000;

/**
 * Collapses a burst of vault edits into one backup. A change that arrives while a backup is already
 * running waits until that run finishes, then waits out a fresh quiet period.
 */
export function createBackupScheduler(run: (userId: string) => Promise<void>, delayMs = BACKUP_DEBOUNCE_MS) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let userId: string | null = null;
  let running = false;
  let again = false;

  async function kick(): Promise<void> {
    const id = userId;
    if (!id) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    again = false;
    try {
      await run(id);
    } catch (error) {
      console.warn('Could not back up after a change', error);
    } finally {
      running = false;
      if (again && userId) {
        again = false;
        arm();
      }
    }
  }

  function arm(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void kick();
    }, delayMs);
  }

  return {
    /** Remember that `userId` changed. The upload waits until edits pause. */
    push(nextUserId: string): void {
      userId = nextUserId;
      arm();
    },
    cancel(): void {
      if (timer) clearTimeout(timer);
      timer = null;
      again = false;
      userId = null;
    },
  };
}
