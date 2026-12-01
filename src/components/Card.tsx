import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, useTheme } from '@/core/theme';

interface CardProps {
  children: ReactNode;
  /** Kept for the callers that name a size; every corner is square now. */
  radius?: keyof Pick<typeof Radius, 'card' | 'panel'>;
  /** Draws the closing hairline under the block. On by default; turn it off for the last row of a group. */
  divider?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * The app's one surface. It has no box: content sits straight on the page and a single hairline underneath
 * separates it from the next block, the way a product list reads on the Hublot site.
 */
export function Card({ children, radius = 'card', divider = true, style }: CardProps) {
  const colors = useTheme();

  return (
    <View
      style={[
        styles.card,
        { borderColor: colors.border, borderRadius: Radius[radius], borderBottomWidth: divider ? StyleSheet.hairlineWidth : 0 },
        style,
      ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: 'transparent' },
});
