import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useVaultLockRequired } from '@/db/hooks';
import { setVaultLockRequired } from '@/db/repositories/preferences';
import { errorMessage } from '@/lib/errorMessage';
import { authenticate, getDeviceSecurity } from '@/services/auth/biometricService';

/**
 * "Require Face ID / Fingerprint for Vault", stored in SQLite. Turning it on needs a device screen lock
 * to exist; turning it off asks the owner to authenticate first, so a borrowed phone cannot disable it.
 */
export function VaultLockToggle() {
  const db = useSQLiteContext();
  const { data: isRequired } = useVaultLockRequired();
  const [isBusy, setIsBusy] = useState(false);

  const change = async (next: boolean) => {
    if (isBusy) return;
    setIsBusy(true);
    try {
      const security = await getDeviceSecurity();
      if (next && security === 'none') {
        Alert.alert(
          'Set up a screen lock first',
          'Add Face ID, a fingerprint or a device passcode in your phone settings, then turn this on.'
        );
        return;
      }
      if (!next && security !== 'none') {
        const outcome = await authenticate('Authenticate to turn off the Vault lock');
        if (!outcome.ok) {
          if (outcome.message !== '') Alert.alert('Vault lock unchanged', outcome.message);
          return;
        }
      }
      await setVaultLockRequired(db, next);
    } catch (error) {
      Alert.alert('Could not save', errorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <SettingRow
      icon={{ ios: 'lock', android: 'lock' }}
      title="Lock the Vault"
      subtitle="Ask once after you open the app. Documents stay open until you close it. The Luxury tab always asks for the device lock."
      switchValue={isRequired ?? true}
      onSwitch={change}
      switchDisabled={isRequired === undefined || isBusy}
    />
  );
}