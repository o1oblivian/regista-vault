import { useHideSplashOnMount } from './splash';

/** Rendered only after the database is open and migrated, so it hides the splash at the right time. */
export function SplashGate() {
  useHideSplashOnMount();
  return null;
}
