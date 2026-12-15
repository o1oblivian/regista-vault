import { Text, type TextStyle } from 'react-native';

import { useTheme } from '@/core/theme';
import { useAutoSync } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';
import { ACCOUNTS_AVAILABLE } from '@/services/auth/authService';

import { saveLocationNote } from '../saveLocation';

/**
 * Where the item lives once saved: this phone, and the account only when signed in with Auto sync on. Shown on the last
 * step of Add item and again on the screen after a save (which Quick Save reaches without that last step).
 */
export function SaveLocationLine({ style }: { style: TextStyle }) {
  const colors = useTheme();
  const { status, user } = useAuth();
  const { data: autoSync } = useAutoSync();
  // Say nothing while the sign-in is still being read, rather than flash "phone only" at someone who is signed in.
  if (status === 'loading') return null;
  const note = saveLocationNote({
    signedIn: status === 'signedIn' && user !== null,
    accountsAvailable: ACCOUNTS_AVAILABLE,
    autoSync,
  });
  return <Text style={[style, { color: colors.textSecondary }]}>{note}</Text>;
}
