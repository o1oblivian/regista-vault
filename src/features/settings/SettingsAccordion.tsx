import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { nextSettingsPanel } from './accordionPanel';

interface SettingsAccordionValue {
  open: string | null;
  toggle: (id: string) => void;
  close: () => void;
}

const SettingsAccordionContext = createContext<SettingsAccordionValue | null>(null);

/**
 * One open row on Settings. Leaving the screen collapses it, so coming back shows the chosen values
 * on closed rows rather than the controls that were open.
 */
export function SettingsAccordionProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      return () => setOpen(null);
    }, [])
  );

  const toggle = useCallback((id: string) => {
    setOpen((current) => nextSettingsPanel(current, id));
  }, []);

  const close = useCallback(() => setOpen(null), []);

  const value = useMemo(() => ({ open, toggle, close }), [open, toggle, close]);
  return <SettingsAccordionContext.Provider value={value}>{children}</SettingsAccordionContext.Provider>;
}

/** Expanded state for one Settings row. Opening it closes every other row. */
export function useSettingsPanel(id: string): { expanded: boolean; toggle: () => void; close: () => void } {
  const accordion = useContext(SettingsAccordionContext);
  if (!accordion) throw new Error('useSettingsPanel needs SettingsAccordionProvider.');
  return {
    expanded: accordion.open === id,
    toggle: () => accordion.toggle(id),
    close: accordion.close,
  };
}
