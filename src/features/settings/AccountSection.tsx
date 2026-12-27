import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
  const { status, user } = useAuth();

  if (status === 'signedIn' && user) {
    return (
      <SettingGroup index={1} title={t('settings.account')}>
        {children}
        <SettingRow
          icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout' }}
          title={t('settings.signOut')}
          subtitle={t('settings.itemsStayOnPhone')}
          onPress={() => void signOut()}
        />
      </SettingGroup>
    );
  }

  return (
    <SettingGroup index={1} title={t('settings.account')}>
      <SettingRow
        icon={{ ios: 'person.crop.circle', android: 'person' }}
        title={t('settings.signInOrCreate')}
        subtitle={
          ACCOUNTS_AVAILABLE
            ? t('settings.accountNote', { limit: STARTER_ITEM_LIMIT })
            : t('settings.worksWithoutAccount')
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
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const signedIn = status === 'signedIn' && user;
  return (
    <SettingGroup index={5} title={t('settings.syncBackup')}>
      {signedIn ? <SyncControls user={user} /> : null}
      <BackupControls userId={signedIn ? user.id : null} />
    </SettingGroup>
  );
}

/** The one irreversible action, kept apart at the bottom of the page. Only shown when signed in. */
export function DeleteAccountSection() {
  const { t } = useTranslation();
  const { status, user } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);

  if (status !== 'signedIn' || !user) return null;

  const remove = async () => {
    const owner = await confirmOwner(t('settings.confirmDeleteAccount'));
    if (!owner.ok) {
      if (owner.reason === 'failed') Alert.alert(t('settings.accountNotDeleted'), owner.message);
      return;
    }
    setIsDeleting(true);
    const result = await deleteAccount();
    setIsDeleting(false);
    if (!result.ok) Alert.alert(t('settings.couldNotDeleteAccount'), result.message);
  };

  const confirmDelete = () =>
    Alert.alert(t('settings.deleteAccountTitle'), t('settings.deleteAccountBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('settings.deleteAccount'), style: 'destructive', onPress: () => void remove() },
    ]);

  return (
    <SettingGroup>
      <SettingRow
        icon={{ ios: 'trash', android: 'delete' }}
        title={t('settings.deleteMyAccount')}
        subtitle={t('settings.deleteMyAccountSub')}
        destructive
        onPress={confirmDelete}
        loading={isDeleting}
      />
    </SettingGroup>
  );
}