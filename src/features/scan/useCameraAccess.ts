import { PermissionStatus, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/**
 * The camera permission for a scanner. The first time the scanner opens it asks for the camera at once, and it asks
 * the system again whenever the app comes back to the foreground.
 */
export function useCameraAccess() {
  const [permission, requestPermission, getPermission] = useCameraPermissions();

  // The first time the scanner opens, ask for the camera at once: nobody opens a scanner to be shown a button.
  const askedOnce = useRef(false);
  useEffect(() => {
    if (!permission || permission.granted || askedOnce.current) return;
    if (permission.status === PermissionStatus.UNDETERMINED && permission.canAskAgain) {
      askedOnce.current = true;
      void requestPermission();
    }
  }, [permission, requestPermission]);

  // A person who was sent to Settings to allow the camera comes back to a scanner that still says "denied" unless it
  // asks again. The hook only reads the permission once, when it mounts.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => subscription.remove();
  }, [getPermission]);

  return { permission, requestPermission };
}
