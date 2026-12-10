import { useEffect, useRef, useState } from 'react';

/**
 * A value being edited on screen and saved a moment after the last change. The screen shows the edit at once;
 * the save (and the reminders it reschedules) waits until the person stops tapping the steppers. Leaving the
 * screen saves straight away, so a change is never lost to the wait.
 *
 * `stored` is what is saved now. The edit shows until `stored` changes to something else, which means the save
 * landed or another part of the app changed it, and then the saved value is the truth.
 */
export function useSavedDraft<T>(
  stored: T | undefined,
  save: (next: T) => Promise<void>,
  delayMs = 400
): [T | undefined, (next: T) => void] {
  const [edit, setEdit] = useState<{ value: T; base: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useRef<(() => void) | null>(null);
  const baseKey = JSON.stringify(stored ?? null);

  const change = (next: T) => {
    setEdit({ value: next, base: baseKey });
    if (timer.current) clearTimeout(timer.current);
    const run = () => {
      timer.current = null;
      flush.current = null;
      save(next).catch((error: unknown) => console.log('Could not save the reminder schedule', error));
    };
    flush.current = run;
    timer.current = setTimeout(run, delayMs);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      flush.current?.();
    },
    []
  );

  const shown = edit && edit.base === baseKey ? edit.value : stored;
  return [shown, change];
}
