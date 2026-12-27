import { Pressable, StyleSheet, Text } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';

interface MoreToggleProps {
  label: string;
  open: boolean;
  onPress: () => void;
}

/** A quiet "More details" / "More options" row that keeps less common fields out of the way until wanted. */
export function MoreToggle({ label, open, onPress }: MoreToggleProps) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${open ? 'Shown.' : 'Hidden.'}`}
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[styles.label, { color: colors.accent }]}>
        {open ? `HIDE ${label.toUpperCase()}` : label.toUpperCase()}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4 },
});
