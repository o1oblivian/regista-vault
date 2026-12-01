import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { haptics } from '@/lib/haptics';
import { backupNow, getBackupInfo, restoreBackup } from '@/services/backup/backupService';

function describeLast(lastBackupAt: number | null | undefined): string {
  if (lastBackupAt === undefined) return 'Checking your last backup…';
  if (lastBackupAt === null) return 'No backup yet. Without one, your items live only on this phone.';
  return `Last backup ${new Date(lastBackupAt).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' })}.`;
}

const message = (error: unknown) => {
  const text = error instanceof Error ? error.message : String(error);
  return /bucket not found/i.test(text) ? 'Backup is not set up on the server yet.' : text;
};

/** Back up the collection to the account's private folder on the server, or bring a backup back to this phone. */
export function BackupControls({ userId }: { userId: string }) {
  const db = useSQLiteContext();
  const [lastBackupAt, setLastBackupAt] = useState<number | null | undefined>(undefined);
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);

  const refresh = useCallback(async () => {
    try {
      setLastBackupAt((await getBackupInfo(userId)).lastBackupAt);
    } catch {
      setLastBackupAt(null);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    getBackupInfo(userId).then(
      (info) => active && setLastBackupAt(info.lastBackupAt),
      () => active && setLastBackupAt(null)
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const backUp = async () => {
    setBusy('backup');
    try {
      const result = await backupNow(db, userId);
      haptics.success();
      const failed = result.filesFailed > 0 ? ` ${result.filesFailed} file(s) could not be uploaded; back up again to retry.` : '';
      Alert.alert('Backed up', `${result.items} ${result.items === 1 ? 'item' : 'items'} saved.${failed}`);
      await refresh();
    } catch (error) {
      Alert.alert('Could not back up', message(error));
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const result = await restoreBackup(db, userId);
      haptics.success();
      const failed = result.filesFailed > 0 ? ` ${result.filesFailed} receipt or warranty file(s) could not be downloaded.` : '';
      Alert.alert(
        'Restore finished',
        `${result.added} added, ${result.updated} updated, ${result.skipped} left as they were.${failed}`
      );
    } catch (error) {
      Alert.alert('Could not restore', message(error));
    } finally {
      setBusy(null);
    }
  };

  const confirmRestore = () =>
    Alert.alert(
      'Restore from backup?',
      'Items and documents from the backup are added to this phone, and newer versions replace older ones. Nothing on this phone is deleted.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', onPress: () => void restore() },
      ]
    );

  return (
    <>
      <SettingRow
        icon={{ ios: 'externaldrive', android: 'backup' }}
        title="Back up now"
        subtitle={describeLast(lastBackupAt)}
        onPress={() => void backUp()}
        loading={busy === 'backup'}
      />
      <SettingRow
        icon={{ ios: 'arrow.down.circle', android: 'download' }}
        title="Restore from backup"
        subtitle="Bring your items, receipts, warranties and insurance back. Item photos stay on the phone they were taken on."
        onPress={confirmRestore}
        loading={busy === 'restore'}
      />
    </>
  );
}
