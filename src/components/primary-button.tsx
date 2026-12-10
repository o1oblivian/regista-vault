import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { LABEL_FONT, Radius, Spacing, useTheme } from '@/core/theme';

type ButtonVariant = 'primary' | 'secondary' | 'danger';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  /**
   * `primary` is the solid black block; `secondary` is a white block with a black hairline; `danger`
   * is a red hairline on white for destructive actions.
   */
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
}: PrimaryButtonProps) {
  const theme = useTheme();
  const isInactive = disabled || loading;

  const palette = {
    primary: { background: theme.brand, border: theme.brand, text: theme.onBrand },
    secondary: { background: 'transparent', border: theme.text, text: theme.text },
    danger: { background: 'transparent', border: theme.tones.danger.border, text: theme.tones.danger.foreground },
  }[variant];
  // A disabled solid button dimmed to 45% leaves its label unreadable. A quiet panel keeps it legible and plainly off.
  const isQuiet = disabled && !loading && variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isInactive, busy: loading }}
      disabled={isInactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isQuiet ? theme.backgroundSelected : palette.background,
          borderColor: isQuiet ? theme.border : palette.border,
          opacity: isQuiet ? 1 : isInactive ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={palette.text} />
      ) : (
        <Text style={[styles.label, { color: isQuiet ? theme.textMuted : palette.text }]}>{label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three - 4,
    borderRadius: Radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: LABEL_FONT,
    fontSize: 12,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
});
