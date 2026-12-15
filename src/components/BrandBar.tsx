import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';

/**
 * The wordmark strip at the top of Home: the name set wide and centred over a hairline, like a boutique header.
 * A quiet search mark at the right opens Find, for looking an item up by serial, QR label or name. `leading` is an
 * optional small mark at the left, such as the vault backup status.
 */
export function BrandBar({ leading }: { leading?: ReactNode }) {
  const colors = useTheme();
  const ripple = useRipple(true);

  return (
    <View style={[styles.bar, { borderBottomColor: colors.border }]}>
      {leading ? <View style={styles.leading}>{leading}</View> : null}
      <Text accessibilityRole="header" style={[styles.mark, { color: colors.text }]}>
        REGISTA
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Find an item by serial, QR code or name"
        android_ripple={ripple}
        hitSlop={12}
        onPress={() => router.push('/find')}
        style={styles.find}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.text} size={20} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  mark: { fontFamily: DISPLAY_FONT, fontSize: 17, letterSpacing: 7, paddingLeft: 7 },
  find: { position: 'absolute', right: Spacing.three, top: 0, bottom: 0, justifyContent: 'center' },
  leading: { position: 'absolute', left: Spacing.three, top: 0, bottom: 0, justifyContent: 'center' },
});
