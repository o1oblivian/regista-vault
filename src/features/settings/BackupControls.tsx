import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { useVaultBackup } from '@/features/backup/useVaultBackup';
import { haptics } from '@/lib/haptics';
import { confirmOwner } from '@/services/auth/biometricService';
import { SIGN_IN_FOR_BACKUP, describeBackupLine, describeBackupMoment } from '@/services/backup/backupCopy';
import type { BackupEnvelope } from '@/services/backup/backupCrypto';
import { backupErrorMessage, fetchBackupEnvelope, restoreBackup } from '@/services/backup/backupService';

/** Back up the collection to the account's private folder on the server, or bring a backup back to this phone. */
export function BackupControls({ userId }: { userId: string | null }) {
  const db = useSQLiteContext();
  const { lastBackupAt, problem, busy: backingUp, backUp } = useVaultBackup(userId);
  const [restoring, setRestoring] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  // Lets "Backed up just now" become a clock time while this screen stays open.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const restore = async (envelope: BackupEnvelope) => {
    if (!userId) return;
    const owner = await confirmOwner('Confirm it is you to restore your backup');
    if (!owner.ok) {
      if (owner.reason === 'failed') Alert.alert('Not restored', owner.message);
      return;
    }
    setRestoring(true);
    try {
      const result = await restoreBackup(db, userId, envelope);
      haptics.success();
      const failed =
        result.filesFailed > 0
          ? ` ${result.filesFailed === 1 ? '1 file' : `${result.filesFailed} files`} could not be downloaded.`
          : '';
      Alert.alert(
        'Restore finished',
        `${result.added} added, ${result.updated} updated, ${result.skipped} left as they were.${failed}`
      );
    } catch (error) {
      Alert.alert('Could not restore', backupErrorMessage(error));
    } finally {
      setRestoring(false);
    }
  };

  const confirmRestore = async () => {
    if (!userId) {
      Alert.alert('Cloud backup', SIGN_IN_FOR_BACKUP);
      return;
    }
    setRestoring(true);
    try {
      const envelope = await fetchBackupEnvelope(userId);
      if (!envelope) {
        Alert.alert('No backup yet', 'There is no backup for this account yet.');
        return;
      }
      const items = envelope.itemCount === 1 ? '1 item' : `${envelope.itemCount} items`;
      Alert.alert(
        'Restore from backup?',
        `Backup from ${describeBackupMoment(envelope.createdAt)}, ${items}. Each item comes back with its photos, receipts, warranties and manuals. Newer versions replace older ones. Nothing on this phone is deleted.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Restore', onPress: () => void restore(envelope) },
        ]
      );
    } catch (error) {
      Alert.alert('Could not restore', backupErrorMessage(error));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <>
      <SettingRow
        icon={{ ios: 'externaldrive', android: 'backup' }}
        title="Back up now"
        subtitle={describeBackupLine({ signedIn: userId !== null, lastBackupAt, problem, now })}
        onPress={() => void backUp()}
        loading={backingUp}
      />
      <SettingRow
        icon={{ ios: 'arrow.down.circle', android: 'download' }}
        title="Restore from backup"
        subtitle="Bring your items back with their photos, receipts, warranties and manuals."
        onPress={() => void confirmRestore()}
        loading={restoring}
      />
    </>
  );
}
