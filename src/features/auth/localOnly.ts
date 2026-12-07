import { useSyncExternalStore } from 'react';

/**
 * Whether this session chose "Continue without an account". It lasts until the app is closed or someone signs in, so
 * signing out later (or opening the app again) brings the welcome screen back. It is not saved, on purpose: the
 * welcome screen is always the first page when nobody is signed in.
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
