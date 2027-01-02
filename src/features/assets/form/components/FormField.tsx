import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';

import { InfoButton, type InfoContent } from './InfoButton';
import { useLeadingSelection } from './useLeadingSelection';

interface FormFieldProps extends Omit<TextInputProps, 'style' | 'value' | 'onChangeText'> {
  label: string;
  /** Keeps the accessibility name and drops the visible label. Used when the placeholder already says what the field is. */
  hideLabel?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  /** Set when Edit item should focus this input after scrolling to it. */
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  /** Grows onto another line so a long name is never cut off mid-word. */
  wrap?: boolean;
  /** Puts a small "i" beside the label. Tapping it explains what belongs in the field. */
  info?: InfoContent;
  /** A pin at the end of the field. Used to read this one number from a photo. */
  pin?: { label: string; onPress: () => void; disabled?: boolean };
  /** A small badge or icon inside the field before the text, such as a shop logo. */
  leadingIcon?: ReactNode;
  /** Highlight colour for the focused underline, label and cursor. Defaults to the theme accent. */
  accentColor?: string;
}

/** Labelled text input drawn as a single underline (the chosen accent while focused) with an inline validation message. */
export function FormField({
  label,
  hideLabel = false,
  value,
  onChangeText,
  error,
  inputRef,
  multiline,
  wrap = false,
  info,
  pin,
  leadingIcon,
  accentColor,
  onFocus,
  onBlur,
  secureTextEntry,
  ...inputProps
}: FormFieldProps) {
  const colors = useTheme();
  const accent = accentColor ?? colors.accent;
  const [isFocused, setIsFocused] = useState(false);
  const [isHidden, setIsHidden] = useState(true);
  const grows = Boolean(multiline || wrap);
  const leading = useLeadingSelection(value, !grows);

  const borderColor = error ? colors.danger : isFocused ? accent : colors.border;
  const canReveal = Boolean(secureTextEntry) && !multiline;

  return (
    <View style={styles.container}>
      {hideLabel ? null : info ? (
        <View style={styles.labelRow}>
          <Text style={[styles.label, { color: isFocused ? accent : colors.textSecondary }]}>{label}</Text>
          <InfoButton info={info} label={`About ${label.toLowerCase()}`} />
        </View>
      ) : (
        <Text style={[styles.label, { color: isFocused ? accent : colors.textSecondary }]}>{label}</Text>
      )}
      {/* The focused underline is 2px; the 1px margin it takes back keeps the form from shifting as focus moves. */}
      <View style={[styles.field, { borderBottomColor: borderColor }, isFocused && styles.fieldFocused]}>
        {leadingIcon ? <View style={styles.leading}>{leadingIcon}</View> : null}
        <TextInput
          {...inputProps}
          ref={inputRef}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          onFocus={(event) => {
            setIsFocused(true);
            leading.onFocus();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setIsFocused(false);
            leading.onBlur();
            onBlur?.(event);
          }}
          onSelectionChange={leading.onSelectionChange}
          selection={leading.selection}
          multiline={grows}
          secureTextEntry={canReveal ? isHidden : secureTextEntry}
          placeholderTextColor={colors.textMuted}
          selectionColor={accent}
          style={[styles.input, multiline && styles.multiline, wrap && !multiline && styles.wrap, { color: colors.text, textAlign: 'left' }]}
        />
        {pin ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pin.label}
            accessibilityState={{ disabled: pin.disabled }}
            disabled={pin.disabled}
            hitSlop={10}
            onPress={pin.onPress}
            style={[styles.pin, pin.disabled && styles.pinDisabled]}>
            <PinIcon color={colors.text} />
          </Pressable>
        ) : null}
        {canReveal ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isHidden ? 'Show password' : 'Hide password'}
            hitSlop={10}
            onPress={() => setIsHidden((hidden) => !hidden)}
            style={styles.eye}>
            <EyeIcon open={!isHidden} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{error}</Text> : null}
    </View>
  );
}

function PinIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path
        d="M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l8.57-8.57a4 4 0 1 1 5.66 5.66l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function EyeIcon({ open, color }: { open: boolean; color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path
        d="M2 12 C5.5 7 8.8 5 12 5 C15.2 5 18.5 7 22 12 C18.5 17 15.2 19 12 19 C8.8 19 5.5 17 2 12 Z"
        fill="none"
        stroke={color}
        strokeWidth={1.4}
      />
      {open ? <Circle cx={12} cy={12} r={2.5} fill={color} /> : <Path d="M5 19 L19 5" stroke={color} strokeWidth={1.4} />}
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  field: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, marginBottom: 1 },
  fieldFocused: { borderBottomWidth: 2, marginBottom: 0 },
  input: { flex: 1, minHeight: Control.height, paddingHorizontal: 0, paddingVertical: 0, fontSize: 16 },
  leading: { paddingRight: 10, justifyContent: 'center' },
  pin: { paddingLeft: 12, paddingVertical: 12 },
  pinDisabled: { opacity: 0.4 },
  eye: { paddingLeft: 12, paddingVertical: 12 },
  multiline: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  wrap: { paddingTop: 14, textAlignVertical: 'top' },
  error: { fontSize: 12 },
});
