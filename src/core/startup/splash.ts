import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { safeNative } from '@/lib/with-timeout';

/** Keeps the native splash visible until the app calls `useHideSplashOnMount`. */
export function keepSplashVisible(): void {
  SplashScreen.preventAutoHideAsync().catch(() => {});
}

/** Hides the splash once the calling component mounts. Bridge call is timeout-wrapped. */
export function useHideSplashOnMount(): void {
  useEffect(() => {
    void safeNative(() => SplashScreen.hideAsync(), 'splash.hide');
  }, []);
}
