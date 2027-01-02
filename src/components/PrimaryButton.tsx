import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { ACCENTS, Control, LABEL_FONT, Radius, useTheme } from '@/core/theme';

import { withAlpha } from './useRipple';

type ButtonVariant = 'primary' | 'ink' | 'secondary' | 'danger' | 'coral';

const CORAL_BUTTON = {
  background: ACCENTS.signal.dark.fill,
  border: ACCENTS.signal.dark.fill,
  text: ACCENTS.signal.dark.on,
} as const;

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  /**
   * `primary` follows the accent. `ink` is the solid confirm and stays light on a dark screen, even when the
   * accent is red. `secondary` is a hairline. `danger` is a red hairline for a destructive action. `coral` is the
   * fixed Regista coral/salmon CTA used by the auth flow, with dark ink for readable contrast.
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
    ink: { background: theme.inverse, border: theme.inverse, text: theme.onInverse },
    secondary: { background: 'transparent', border: theme.text, text: theme.text },
    danger: { background: 'transparent', border: theme.tones.danger.border, text: theme.tones.danger.foreground },
    coral: CORAL_BUTTON,
  }[variant];
  // A disabled solid button dimmed to 45% leaves its label unreadable. A quiet panel keeps it legible and plainly off.
  const isQuiet = disabled && !loading && (variant === 'primary' || variant === 'ink' || variant === 'coral');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isInactive, busy: loading }}
      android_ripple={{ color: withAlpha(palette.text, 0.18) }}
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
        <Text
          style={[styles.label, { color: isQuiet ? theme.textMuted : palette.text }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: Control.height,
    paddingHorizontal: Control.padX,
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
