import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert } from 'react-native';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { STARTER_ITEM_LIMIT } from '@/domain/subscription/tiers';
import { useAuth } from '@/features/auth/AuthContext';
import { SyncControls } from '@/features/sync/SyncControls';
import { ACCOUNTS_AVAILABLE, deleteAccount, signOut } from '@/services/auth/authService';
import { confirmOwner } from '@/services/auth/biometricService';

import { BackupControls } from './BackupControls';

/** Who is signed in, with a way out; otherwise an invitation to sign in. */
export function AccountSection({ children }: { children?: ReactNode }) {
  const { status, user } = useAuth();

  if (status === 'signedIn' && user) {
    return (
      <SettingGroup index={1} title="Account">
        {children}
        <SettingRow
          icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }}
          title="Sign out"
          subtitle="Your items stay on this phone."
          onPress={() => void signOut()}
        />
      </SettingGroup>
    );
  }

  return (
    <SettingGroup index={1} title="Account">
      <SettingRow
        icon={{ ios: 'person.crop.circle', android: 'person' }}
        title="Sign in or create account"
        subtitle={
          ACCOUNTS_AVAILABLE
            ? `Sync across devices, keep a backup and choose a plan. Your first ${STARTER_ITEM_LIMIT} items need no account.`
            : 'Regista works fully without an account.'
        }
        onPress={() => router.push('/account')}
        loading={status === 'loading'}
      />
      {children}
    </SettingGroup>
  );
}

/** Keeping the collection safe and in step across devices. Backup stays visible when signed out so the reason is on screen. */
export function SyncBackupSection() {
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn' && user;
  return (
    <SettingGroup index={5} title="Sync and backup">
      {signedIn ? <SyncControls user={user} /> : null}
      <BackupControls userId={signedIn ? user.id : null} />
    </SettingGroup>
  );
}

/** The one irreversible action, kept apart at the bottom of the page. Only shown when signed in. */
export function DeleteAccountSection() {
  const { status, user } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);

  if (status !== 'signedIn' || !user) return null;

  const remove = async () => {
    const owner = await confirmOwner('Confirm it is you to delete your Regista account');
    if (!owner.ok) {
      if (owner.reason === 'failed') Alert.alert('Account not deleted', owner.message);
      return;
    }
    setIsDeleting(true);
    const result = await deleteAccount();
    setIsDeleting(false);
    if (!result.ok) Alert.alert('Could not delete your account', result.message);
  };

  const confirmDelete = () =>
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, your synced records and your backup. Items and documents on this phone are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete account', style: 'destructive', onPress: () => void remove() },
      ]
    );

  return (
    <SettingGroup>
      <SettingRow
        icon={{ ios: 'trash', android: 'delete' }}
        title="Delete my account"
        subtitle="Permanently removes your account, synced records and backup. Items on this phone are kept."
        destructive
        onPress={confirmDelete}
        loading={isDeleting}
      />
    </SettingGroup>
  );
}