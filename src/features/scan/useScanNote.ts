import { useCallback, useEffect, useRef, useState } from 'react';

/** How long a "that was not it" line stays up before the usual advice returns. */
const NOTE_MS = 5000;

/** A short line shown over the camera. `say` replaces it and starts the clock again. */
export function useScanNote() {
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((message: string) => {
    setNote(message);
    if (noteTimer.current !== null) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => {
      noteTimer.current = null;
      setNote(null);
    }, NOTE_MS);
  }, []);
  useEffect(
    () => () => {
      if (noteTimer.current !== null) clearTimeout(noteTimer.current);
    },
    []
  );
  return { note, say };
}
