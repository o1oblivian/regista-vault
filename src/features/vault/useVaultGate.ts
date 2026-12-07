import { useEffect, useRef, useState } from 'react';

import { haptics } from '@/lib/haptics';
import { authenticate, getDeviceSecurity, VAULT_PROMPT, type DeviceSecurity } from '@/services/biometricService';

/** How long the "unlocked" moment is held before the Vault contents appear. */
const GRANT_HOLD_MS = 950;

/**
 * One successful unlock lasts until this process ends. Opening a receipt pushes another screen and
 * blurs the Vault; that used to clear the unlock. Closing the app throws this away, so the next
 * launch starts locked again.
 */
let sessionUnlocked = false;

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
 * Decides whether the Vault is readable. It starts locked when the app opens, then stays open after one
 * successful biometric prompt until the app is closed. Opening a document or leaving the tab does not
 * lock it again. A device with no screen lock at all cannot authenticate anyone, so the Vault is left
 * open there rather than locking the owner out.
 */
export function useVaultGate(isLockRequired: boolean): VaultGate {
  const [isUnlocked, setIsUnlocked] = useState(sessionUnlocked);
  const [isGranted, setIsGranted] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [message, setMessage] = useState('');
  const [security, setSecurity] = useState<DeviceSecurity | null>(null);
  const grantTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      sessionUnlocked = true;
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
