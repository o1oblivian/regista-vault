import { StyleSheet, Text, View } from 'react-native';

import { DISPLAY_FONT, useTheme } from '@/core/theme';

/**
 * The wordmark strip at the top of Home: the name set wide and centred over a hairline, like a boutique header.
 * It carries nothing else. Search and scan sit once, in the toolbar under the totals.
 */
export function BrandBar() {
  const colors = useTheme();

  return (
    <View style={[styles.bar, { borderBottomColor: colors.border }]}>
      <Text accessibilityRole="header" style={[styles.mark, { color: colors.text }]}>
        REGISTA
      </Text>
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
});
