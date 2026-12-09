import { useCallback, useEffect, useMemo, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { ScrollView, View, type TextInput } from 'react-native';

import { EDIT_FOCUS_TARGETS, focusesText, type EditFocus } from './editFocus';

export type EditScrollHandle = ComponentRef<typeof ScrollView>;
export type EditContentHandle = ComponentRef<typeof View>;
type InputHandle = ComponentRef<typeof TextInput>;

interface LayoutTarget {
  measureLayout(
    relativeTo: object,
    onSuccess: (x: number, y: number, width: number, height: number) => void,
    onFail?: () => void,
  ): void;
}

export interface EditFocusHandles {
  bindInput: Record<EditFocus, (node: InputHandle | null) => void>;
  setAnchor: (name: EditFocus, node: EditContentHandle | null) => void;
  onReady: () => void;
}

/**
 * Scrolls `scrollRef` to `focus` after that field has laid out, then focuses its input.
 * No target, or a target that never mounts, leaves the form at the top.
 * The scroll and content refs stay in the form so they can be passed straight to `ref`.
 */
export function useEditFocus(
  focus: EditFocus | undefined,
  scrollRef: RefObject<EditScrollHandle | null>,
  contentRef: RefObject<EditContentHandle | null>,
): EditFocusHandles {
  const focusRef = useRef(focus);
  const anchors = useRef<Partial<Record<EditFocus, EditContentHandle | null>>>({});
  const inputs = useRef<Partial<Record<EditFocus, InputHandle | null>>>({});
  const revealed = useRef(false);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setAnchor = useCallback((name: EditFocus, node: EditContentHandle | null) => {
    anchors.current[name] = node;
  }, []);

  const bindInput = useMemo(() => {
    const binders = {} as Record<EditFocus, (node: InputHandle | null) => void>;
    for (const name of EDIT_FOCUS_TARGETS) {
      binders[name] = (node) => {
        inputs.current[name] = node;
      };
    }
    return binders;
  }, []);

  const focusInput = useCallback((key: EditFocus) => {
    if (!focusesText(key)) return;
    inputs.current[key]?.focus();
  }, []);

  const reveal = useCallback(
    (fallbackFocus: boolean) => {
      const key = focusRef.current;
      const scroll = scrollRef.current;
      const content = contentRef.current;
      if (!key || revealed.current || !scroll) return;
      const anchor = anchors.current[key];
      if (!anchor || !content) {
        if (fallbackFocus) focusInput(key);
        return;
      }
      const land = (y: number) => {
        if (revealed.current) return;
        revealed.current = true;
        scroll.scrollTo({ y: Math.max(0, y - 12), animated: true });
        if (focusTimer.current) clearTimeout(focusTimer.current);
        focusTimer.current = setTimeout(() => focusInput(key), 60);
      };
      try {
        (anchor as unknown as LayoutTarget).measureLayout(
          content,
          (_x, y, _width, height) => {
            if (height <= 0 || y <= 0) {
              if (fallbackFocus) focusInput(key);
              return;
            }
            land(y);
          },
          () => {
            if (fallbackFocus) focusInput(key);
          },
        );
      } catch {
        if (fallbackFocus) focusInput(key);
      }
    },
    [contentRef, focusInput, scrollRef],
  );

  const onReady = useCallback(() => {
    requestAnimationFrame(() => reveal(false));
  }, [reveal]);

  useEffect(() => {
    focusRef.current = focus;
    revealed.current = false;
    if (!focus) return undefined;
    const frame = requestAnimationFrame(() => reveal(false));
    const soon = setTimeout(() => reveal(false), 80);
    const later = setTimeout(() => reveal(true), 420);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(soon);
      clearTimeout(later);
      if (focusTimer.current) clearTimeout(focusTimer.current);
    };
  }, [focus, reveal]);

  return useMemo(() => ({ bindInput, setAnchor, onReady }), [bindInput, setAnchor, onReady]);
}

/** Marks the view Edit item measures and scrolls to. */
export function FocusAnchor({
  name,
  active,
  handles,
  children,
}: {
  name: EditFocus;
  active: boolean;
  handles: EditFocusHandles;
  children: ReactNode;
}) {
  const ref = useCallback(
    (node: EditContentHandle | null) => {
      handles.setAnchor(name, node);
    },
    [handles, name],
  );

  return (
    <View ref={ref} collapsable={false} onLayout={active ? handles.onReady : undefined}>
      {children}
    </View>
  );
}
