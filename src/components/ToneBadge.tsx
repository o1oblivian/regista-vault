import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme, type ToneName } from '@/core/theme';

interface ToneBadgeProps {
  label: string;
  tone: ToneName;
  /**
   * `micro` is the smallest uppercase metadata tag; `status` and `caps` are slightly larger. All three are plain
   * tracked-out text with a small marker: no box, no border, no tinted fill.
   */
  variant?: 'micro' | 'status' | 'caps';
  /** Replaces the marker with a leading icon drawn in the badge's text color. */
  renderIcon?: (color: string) => ReactNode;
}

/**
 * A quiet status tag in the Hublot manner: uppercase text and a small marker, nothing around it.
 * Everything is black or grey. Only `danger` borrows the signal color, so red always means "act on this".
 */
export function ToneBadge({ label, tone, variant = 'status', renderIcon }: ToneBadgeProps) {
  const colors = useTheme();
  const isMicro = variant === 'micro';

  const isDanger = tone === 'danger';
  const isSolid = tone === 'success' || isDanger;
  const textColor = isDanger ? colors.tones.danger.foreground : isSolid ? colors.text : colors.textSecondary;

  return (
    <View style={styles.tag}>
      {renderIcon ? (
        renderIcon(textColor)
      ) : (
        <View
          style={[
            styles.dot,
            isSolid ? { backgroundColor: textColor } : { borderColor: textColor, borderWidth: 1 },
          ]}
        />
      )}
      <Text style={[isMicro ? styles.labelMicro : styles.labelStatus, { color: textColor }]}>{label.toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: Spacing.one + 2,
  },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
  labelMicro: { fontFamily: LABEL_FONT, fontSize: 9, letterSpacing: 1.2 },
  labelStatus: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.2 },
});
