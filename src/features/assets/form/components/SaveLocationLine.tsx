import { Text, type TextStyle } from 'react-native';

import { useTheme } from '@/core/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { ACCOUNTS_AVAILABLE } from '@/services/auth/authService';

import { saveLocationNote } from '../saveLocation';

/** Where the item lives once saved: this phone, and the account's backup when someone is signed in. */
export function SaveLocationLine({ style }: { style: TextStyle }) {
  const colors = useTheme();
  const { status, user } = useAuth();
  // Say nothing while the sign-in is still being read, rather than flash "phone only" at someone who is signed in.
  if (status === 'loading') return null;
  const note = saveLocationNote({
    signedIn: status === 'signedIn' && user !== null,
    accountsAvailable: ACCOUNTS_AVAILABLE,
  });
  return <Text style={[style, { color: colors.textSecondary }]}>{note}</Text>;
}
