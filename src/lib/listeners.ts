/**
 * The change listeners of a small module-level store. `subscribe` has the shape `useSyncExternalStore` wants, and
 * `notify` tells every subscriber that the value they read has changed.
 */
export function createListeners(): { subscribe: (listener: () => void) => () => void; notify: () => void } {
  const listeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify() {
      for (const listener of listeners) listener();
    },
  };
}
