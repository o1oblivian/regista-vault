import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { haptics } from '@/lib/haptics';
import { authenticate, getDeviceSecurity, VAULT_PROMPT, type DeviceSecurity } from '@/services/biometricService';

/** How long the "unlocked" moment is held before the Vault contents appear. */
const GRANT_HOLD_MS = 950;

interface VaultGate {
  /** True while the Vault contents must stay hidden behind the lock overlay. */
  isLocked: boolean;
  isAuthenticating: boolean;
  /** True during the short unlock ceremony after a successful authentication. */
  isGranted: boolean;
  message: string;
  unlock: () => Promise<void>;
}

/**
 * Decides whether the Vault is readable. It starts locked every time the tab is opened, locks again
 * when the user leaves the tab or sends the app to the background, and unlocks only after the system
 * biometric prompt succeeds. A device with no screen lock at all cannot authenticate anyone, so the
 * Vault is left open there rather than locking the owner out.
 */
export function useVaultGate(isLockRequired: boolean): VaultGate {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [isGranted, setIsGranted] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [message, setMessage] = useState('');
  const [security, setSecurity] = useState<DeviceSecurity | null>(null);
  const grantTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const relock = useCallback(() => {
    if (grantTimer.current) clearTimeout(grantTimer.current);
    grantTimer.current = null;
    setIsGranted(false);
    setIsUnlocked(false);
  }, []);

  useEffect(() => {
    let active = true;
    // getDeviceSecurity resolves to 'none' on failure, so it never rejects.
    void getDeviceSecurity().then((level) => {
      if (active) setSecurity(level);
    });
    return () => {
      active = false;
    };
  }, []);

  // Leaving the tab locks it again.
  useFocusEffect(
    useCallback(() => {
      return () => {
        relock();
        setMessage('');
      };
    }, [relock])
  );

  // So does sending the app to the background. `inactive` is ignored: iOS reports it during Face ID itself.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') relock();
    });
    return () => subscription.remove();
  }, [relock]);

  useEffect(
    () => () => {
      if (grantTimer.current) clearTimeout(grantTimer.current);
    },
    []
  );

  const unlock = async () => {
    if (isAuthenticating || isGranted) return;
    setIsAuthenticating(true);
    setMessage('');
    const outcome = await authenticate(VAULT_PROMPT);
    if (outcome.ok) {
      haptics.success();
      setIsGranted(true);
      grantTimer.current = setTimeout(() => {
        setIsUnlocked(true);
        setIsGranted(false);
        grantTimer.current = null;
      }, GRANT_HOLD_MS);
    } else {
      if (outcome.reason === 'failed') haptics.error();
      setMessage(outcome.message);
    }
    setIsAuthenticating(false);
  };

  const isOpenWithoutLock = !isLockRequired || security === 'none';
  return { isLocked: !isOpenWithoutLock && !isUnlocked, isAuthenticating, isGranted, message, unlock };
}
