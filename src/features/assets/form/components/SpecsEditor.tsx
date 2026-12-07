import { Pressable, StyleSheet, Text, TextInput, View, type TextStyle, type StyleProp } from 'react-native';

import { Radius, useTheme } from '@/core/theme';

import { newSpecRow, type SpecRow } from '../formValues';
import { useLeadingSelection } from './useLeadingSelection';

interface SpecsEditorProps {
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
}

/** Editable list of spec pairs such as "Screen" / `65" OLED 4K 120Hz`. */
export function SpecsEditor({ rows, onChange }: SpecsEditorProps) {
  const colors = useTheme();
  const inputStyle = [
    styles.input,
    { color: colors.text, backgroundColor: colors.backgroundElement, borderColor: colors.borderSubtle },
  ];

  const updateRow = (id: string, patch: Partial<SpecRow>) =>
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));

  const removeRow = (id: string) => {
    const remaining = rows.filter((row) => row.id !== id);
    onChange(remaining.length > 0 ? remaining : [newSpecRow()]);
  };

  return (
    <View style={styles.container}>
      {rows.map((row) => (
        <View key={row.id} style={styles.row}>
          <SpecInput
            label="Spec name"
            value={row.key}
            onChangeText={(key) => updateRow(row.id, { key })}
            placeholder="Spec"
            placeholderTextColor={colors.textMuted}
            style={[inputStyle, styles.keyInput]}
          />
          <SpecInput
            label="Spec value"
            value={row.value}
            onChangeText={(value) => updateRow(row.id, { value })}
            placeholder="Value"
            placeholderTextColor={colors.textMuted}
            style={[inputStyle, styles.valueInput]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove spec"
            hitSlop={8}
            onPress={() => removeRow(row.id)}>
            <Text style={[styles.remove, { color: colors.textMuted }]}>✕</Text>
          </Pressable>
        </View>
      ))}
      <Pressable accessibilityRole="button" onPress={() => onChange([...rows, newSpecRow()])}>
        <Text style={[styles.add, { color: colors.accent }]}>+ Add spec</Text>
      </Pressable>
    </View>
  );
}

function SpecInput({
  label,
  value,
  onChangeText,
  style,
  ...rest
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  style: StyleProp<TextStyle>;
  placeholder: string;
  placeholderTextColor: string;
}) {
  const leading = useLeadingSelection(value);
  return (
    <TextInput
      {...rest}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      onFocus={leading.onFocus}
      onBlur={leading.onBlur}
      onSelectionChange={leading.onSelectionChange}
      selection={leading.selection}
      style={[style, styles.aligned]}
    />
  );
}

const styles = StyleSheet.create({
  aligned: { textAlign: 'left' },
  container: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: Radius.chip,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 14,
  },
  keyInput: { flex: 2 },
  valueInput: { flex: 3 },
  remove: { fontSize: 16, paddingHorizontal: 4 },
  add: { fontSize: 14, fontWeight: '600' },
});
