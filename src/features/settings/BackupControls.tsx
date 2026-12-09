import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { SettingRow } from '@/components/SettingRow';
import { haptics } from '@/lib/haptics';
import { describeBackupMoment, describeBackupTime } from '@/services/backup/backupCopy';
import { backupErrorMessage, backupNow, fetchBackupEnvelope, getBackupInfo, restoreBackup } from '@/services/backup/backupService';
import type { BackupEnvelope } from '@/services/backup/backupCrypto';
import { confirmOwner } from '@/services/biometricService';

const SIGN_IN = 'Sign in to enable cloud backup.';

function describeLast(lastBackupAt: number | null | undefined, problem: string | null): string {
  if (problem) return problem;
  if (lastBackupAt === undefined) return 'Checking your last backup…';
  if (lastBackupAt === null) return 'No backup yet. Without one, your items live only on this phone.';
  return describeBackupTime(lastBackupAt);
}

/** Back up the collection to the account's private folder on the server, or bring a backup back to this phone. */
export function BackupControls({ userId }: { userId: string | null }) {
  const db = useSQLiteContext();
  const [lastBackupAt, setLastBackupAt] = useState<number | null | undefined>(userId ? undefined : null);
  const [problem, setProblem] = useState<string | null>(userId ? null : SIGN_IN);
  const [busy, setBusy] = useState<'backup' | 'restore' | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setProblem(SIGN_IN);
      setLastBackupAt(null);
      return;
    }
    try {
      setProblem(null);
      setLastBackupAt((await getBackupInfo(userId)).lastBackupAt);
    } catch (error) {
      setLastBackupAt(null);
      setProblem(backupErrorMessage(error));
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    if (!userId) return;
    getBackupInfo(userId).then(
      (info) => {
        if (!active) return;
        setProblem(null);
        setLastBackupAt(info.lastBackupAt);
      },
      (error: unknown) => {
        if (!active) return;
        setLastBackupAt(null);
        setProblem(backupErrorMessage(error));
      }
    );
    return () => {
      active = false;
    };
  }, [userId]);

  const backUp = async () => {
    if (!userId) {
      Alert.alert('Cloud backup', SIGN_IN);
      return;
    }
    setBusy('backup');
    try {
      const result = await backupNow(db, userId);
      haptics.success();
      const items = `${result.items} ${result.items === 1 ? 'item' : 'items'} saved.`;
      const papers = result.filesUploaded > 0 ? ` ${result.filesUploaded} receipt and warranty file(s) saved.` : '';
      const photos = result.filesFailed === 0 ? ' Item photos stay on this phone.' : '';
      const missing = result.filesMissing > 0 ? ` ${result.filesMissing} file(s) are not on this phone.` : '';
      const failed =
        result.filesFailed > 0
          ? ` ${result.filesFailed} file(s) could not be uploaded${result.fileError ? ` (${result.fileError})` : ''}. Back up again to retry.`
          : '';
      Alert.alert('Backed up', `${items}${papers}${photos}${missing}${failed}`);
      await refresh();
    } catch (error) {
      Alert.alert('Could not back up', backupErrorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const restore = async (envelope: BackupEnvelope) => {
    if (!userId) return;
    const owner = await confirmOwner('Confirm it is you to restore your backup');
    if (!owner.ok) {
      if (owner.reason === 'failed') Alert.alert('Not restored', owner.message);
      return;
    }
    setBusy('restore');
    try {
      const result = await restoreBackup(db, userId, envelope);
      haptics.success();
      const failed = result.filesFailed > 0 ? ` ${result.filesFailed} receipt or warranty file(s) could not be downloaded.` : '';
      Alert.alert(
        'Restore finished',
        `${result.added} added, ${result.updated} updated, ${result.skipped} left as they were.${failed}`
      );
    } catch (error) {
      Alert.alert('Could not restore', backupErrorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  const confirmRestore = async () => {
    if (!userId) {
      Alert.alert('Cloud backup', SIGN_IN);
      return;
    }
    setBusy('restore');
    try {
      const envelope = await fetchBackupEnvelope(userId);
      if (!envelope) {
        Alert.alert('No backup yet', 'There is no backup for this account yet.');
        return;
      }
      const items = envelope.itemCount === 1 ? '1 item' : `${envelope.itemCount} items`;
      Alert.alert(
        'Restore from backup?',
        `Backup from ${describeBackupMoment(envelope.createdAt)}, ${items}. Items, service records, warranties and custom fields are added to this phone, and newer versions replace older ones. Nothing on this phone is deleted.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Restore', onPress: () => void restore(envelope) },
        ]
      );
    } catch (error) {
      Alert.alert('Could not restore', backupErrorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <SettingRow
        icon={{ ios: 'externaldrive', android: 'backup' }}
        title="Back up now"
        subtitle={describeLast(lastBackupAt, problem)}
        onPress={() => void backUp()}
        loading={busy === 'backup'}
      />
      <SettingRow
        icon={{ ios: 'arrow.down.circle', android: 'download' }}
        title="Restore from backup"
        subtitle="Bring your items, receipts and warranties back. Item photos stay on the phone they were taken on."
        onPress={() => void confirmRestore()}
        loading={busy === 'restore'}
      />
    </>
  );
}
