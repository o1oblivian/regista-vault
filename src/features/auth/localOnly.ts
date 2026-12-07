import { useSyncExternalStore } from 'react';

/**
 * Whether this visit chose "Continue without an account". It is not saved. Closing the app before setup is finished
 * brings the auth screen back. Finishing setup is saved separately, and that is what opens the vault next time.
 */
let chosen = false;
const listeners = new Set<() => void>();

export function setLocalOnly(value: boolean): void {
  if (chosen === value) return;
  chosen = value;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useLocalOnly(): boolean {
  return useSyncExternalStore(subscribe, () => chosen, () => chosen);
}
