import { useHideSplashWhen } from './splash';

/**
 * Rendered only after the database is open and migrated. It hides the splash once that is true and the
 * black root container (fonts loaded) has also been laid out.
 */
export function SplashGate({ rootLaidOut }: { rootLaidOut: boolean }) {
  useHideSplashWhen(rootLaidOut);
  return null;
}
