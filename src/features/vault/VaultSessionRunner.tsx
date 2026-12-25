import { useEffect } from 'react';
import { AppState } from 'react-native';

import { setDeviceHasNoLock, vaultsLeft, vaultsReturned } from '@/db/vaultSession';
import { deviceHasNoLock } from '@/services/auth/biometricService';

/**
 * Renders nothing. Tells each Vault when the app leaves and returns, so each can lock on its own clock, and keeps
 * track of whether this phone has a screen lock at all. Without one nobody can authenticate, so the Vaults stay open
 * there rather than shutting the owner out.
 */
export function VaultSessionRunner() {
  useEffect(() => {
    let active = true;
    const checkDevice = () => {
      void deviceHasNoLock().then((none) => {
        if (active) setDeviceHasNoLock(none);
      });
    };

    checkDevice();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') vaultsLeft(Date.now());
      if (state !== 'active') return;
      vaultsReturned(Date.now());
      // A screen lock can be added or removed in the phone's settings while the app is away.
      checkDevice();
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return null;
}
