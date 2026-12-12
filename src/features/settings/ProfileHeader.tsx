import { StyleSheet, Text, View } from 'react-native';

import { RedRule } from '@/components/RedRule';
import { SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { useAuth } from '@/features/auth/AuthContext';

/** Who this is: the name in italic, then the short rule. */
export function ProfileHeader() {
  const colors = useTheme();
  const { status, user } = useAuth();
  const isSignedIn = status === 'signedIn' && user !== null;

  const name = isSignedIn ? user?.name?.trim() || user?.email?.split('@')[0] || 'Your collection' : 'Welcome to Regista';
  const caption = isSignedIn ? (user?.email ?? '') : 'Stored on this phone. Sign in to sync and back up.';

  return (
    <View style={styles.header}>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
        {name}
      </Text>
      <RedRule />
      {caption ? (
        <Text style={[styles.caption, { color: colors.textSecondary }]} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'flex-start', gap: Spacing.two, paddingTop: Spacing.two },
  name: { fontFamily: SERIF_FONT, fontSize: 30, lineHeight: 36, maxWidth: '100%' },
  caption: { fontSize: 14, lineHeight: 18 },
});
