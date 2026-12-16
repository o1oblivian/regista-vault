import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

/** Same black as the native splash and the Android window, so no frame between them shows another colour. */
export const SPLASH_BACKGROUND = '#000000';

/** Hard ceiling: fonts, layout, or database init must never leave the splash up forever. */
export const SPLASH_SAFETY_MS = 4_000;

let hideRequested = false;
let safetyTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * Hides the native splash. `hideAsync` always runs inside try/finally so a failed hide cannot
 * leave a second waiter hanging, and so a late safety timer is a no-op once hide has started.
 */
async function hideSplashOnce(): Promise<void> {
  if (hideRequested) return;
  hideRequested = true;
  if (safetyTimer != null) {
    clearTimeout(safetyTimer);
    safetyTimer = null;
  }
  try {
    await SplashScreen.hideAsync();
  } catch {
    // Already hidden, or the native splash module is unavailable (web / Expo Go edge cases).
  } finally {
    // `hideRequested` stays true so a second call from the safety timer is a no-op.
  }
}

function hideSplash(): void {
  void hideSplashOnce();
}

/** Keeps the native splash visible until the app hides it, with a 4s safety hide if startup stalls. */
export function keepSplashVisible(): void {
  SplashScreen.preventAutoHideAsync().catch(() => {});
  if (safetyTimer == null && !hideRequested) {
    safetyTimer = setTimeout(hideSplash, SPLASH_SAFETY_MS);
  }
}

/** Hides the splash once the calling component mounts. */
export function useHideSplashOnMount(): void {
  useEffect(() => {
    hideSplash();
  }, []);
}

/**
 * Hides the splash once `ready` is true, after two more frames have been drawn. The extra frames let the
 * black root view paint under the logo, so Android never fades it over a half-drawn window.
 */
export function useHideSplashWhen(ready: boolean): void {
  useEffect(() => {
    if (!ready) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(hideSplash);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [ready]);
}
