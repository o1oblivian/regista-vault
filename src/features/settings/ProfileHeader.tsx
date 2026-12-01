import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { useAuth } from '@/features/auth/AuthContext';

const AVATAR = 64;

/** Who this is, once. Everything else on the page is a setting, so nothing here repeats it. */
export function ProfileHeader() {
  const colors = useTheme();
  const { status, user } = useAuth();
  const isSignedIn = status === 'signedIn' && user !== null;

  const name = isSignedIn ? user?.name?.trim() || user?.email?.split('@')[0] || 'Your collection' : 'Welcome to Regista';
  const caption = isSignedIn ? (user?.email ?? '') : 'Stored on this phone. Sign in to sync and back up.';

  return (
    <View style={styles.header}>
      <View style={[styles.avatar, { backgroundColor: colors.inverse }]}>
        <Text style={[styles.initial, { color: colors.onInverse }]}>{name.charAt(0).toUpperCase()}</Text>
      </View>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
        {name}
      </Text>
      {caption ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 6, paddingTop: 8 },
  avatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 28, fontWeight: '600' },
  name: { fontSize: 20, fontWeight: '700', marginTop: 8, maxWidth: '90%' },
  caption: { fontSize: 14, textAlign: 'center', maxWidth: '85%' },
});
