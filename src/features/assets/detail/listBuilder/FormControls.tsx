import { Pressable, Text, TextInput, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';

import { createStyles } from './listBuilderStyles';

export function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T | '';
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <View style={styles.choice}>
      <Text style={styles.label}>{label}</Text>
      <ChoiceChips options={options} selected={value === '' ? undefined : value} onSelect={onChange} scrollable />
    </View>
  );
}

export function Field({
  label,
  value,
  onChangeText,
  onBlur,
  multiline = false,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  onBlur?: () => void;
  multiline?: boolean;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
}) {
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onBlur={onBlur}
        multiline={multiline}
        keyboardType={keyboardType}
        accessibilityLabel={label}
        placeholderTextColor={theme.textMuted}
        style={[styles.input, multiline && styles.multiline]}
      />
    </View>
  );
}

export function CopyButton({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  const styles = createStyles(theme);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.copy}>
      <Text style={styles.copyLabel}>{label}</Text>
    </Pressable>
  );
}
