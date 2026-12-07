import { useEffect, useRef, useState } from 'react';
import type { TextInputSelectionChangeEvent } from 'react-native';

/**
 * Keeps a single-line field showing its first character after a value is filled in.
 * A long auto-filled name or URL otherwise opens scrolled to the end, so the start is clipped.
 * While the field is focused the caret moves freely.
 */
export function useLeadingSelection(value: string, active = true) {
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>({ start: 0, end: 0 });
  const focused = useRef(false);

  useEffect(() => {
    if (!active || focused.current) return;
    setSelection({ start: 0, end: 0 });
  }, [value, active]);

  return {
    selection: active ? selection : undefined,
    onFocus: () => {
      focused.current = true;
      setSelection(undefined);
    },
    onBlur: () => {
      focused.current = false;
      if (active) setSelection({ start: 0, end: 0 });
    },
    onSelectionChange: (event: TextInputSelectionChangeEvent) => {
      if (focused.current && active) setSelection(event.nativeEvent.selection);
    },
  };
}
