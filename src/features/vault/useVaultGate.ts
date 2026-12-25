import { useEffect, useRef, useState } from 'react';

import { useVaultLocked } from '@/db/hooks';
import { unlockVault, type VaultName } from '@/db/vaultSession';
import { haptics } from '@/lib/haptics';
import { authenticate, VAULT_PROMPT } from '@/services/auth/biometricService';

/** How long the "unlocked" moment is held before the Vault contents appear. */
const GRANT_HOLD_MS = 950;

interface VaultGate {
  /** True while the contents must stay hidden behind the lock overlay. */
  isLocked: boolean;
  isAuthenticating: boolean;
  /** True during the short unlock ceremony after a successful authentication. */
  isGranted: boolean;
  message: string;
  unlock: () => Promise<void>;
}

/**
 * The lock overlay's state for one screen and one Vault. Documents and Luxury are separate (`vaultSession`): unlocking
 * here opens the named one everywhere and never the other. `isLockRequired` false is the owner's setting for the
 * documents Vault; Luxury items stay out of it all the same.
 */
export function useVaultGate(vault: VaultName, isLockRequired = true): VaultGate {
  const vaultLocked = useVaultLocked(vault);
  const [isGranted, setIsGranted] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [message, setMessage] = useState('');
  const grantTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (!grantTimer.current) return;
      // Leaving during the ceremony does not undo an authentication that succeeded.
      clearTimeout(grantTimer.current);
      grantTimer.current = null;
      unlockVault(vault);
    },
    [vault]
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
        grantTimer.current = null;
        unlockVault(vault);
        setIsGranted(false);
      }, GRANT_HOLD_MS);
    } else {
      if (outcome.reason === 'failed') haptics.error();
      setMessage(outcome.message);
    }
    setIsAuthenticating(false);
  };

  return { isLocked: isLockRequired && vaultLocked, isAuthenticating, isGranted, message, unlock };
}
