import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { safeNative } from '@/lib/with-timeout';

/** Same black as the native splash and the Android window, so no frame between them shows another colour. */
export const SPLASH_BACKGROUND = '#000000';

/** Keeps the native splash visible until the app calls `useHideSplashOnMount` or `useHideSplashWhen`. */
export function keepSplashVisible(): void {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

function hideSplash(): void {
  void safeNative(() => SplashScreen.hideAsync(), 'splash.hide');
}

/** Hides the splash once the calling component mounts. Bridge call is timeout-wrapped. */
export function useHideSplashOnMount(): void {
  useEffect(hideSplash, []);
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
