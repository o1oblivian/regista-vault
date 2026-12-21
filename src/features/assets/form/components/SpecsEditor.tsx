import { Pressable, StyleSheet, Text, TextInput, View, type TextStyle, type StyleProp } from 'react-native';

import { Control, LABEL_FONT, Radius, useTheme } from '@/core/theme';

import { newSpecRow, type SpecRow } from '../formValues';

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
  return (
    <TextInput
      {...rest}
      accessibilityLabel={label}
      value={value}
      multiline
      onChangeText={onChangeText}
      style={[style, styles.aligned, styles.wrap]}
    />
  );
}

const styles = StyleSheet.create({
  aligned: { textAlign: 'left' },
  container: { gap: Control.gap },
  row: { flexDirection: 'row', alignItems: 'center', gap: Control.gap },
  input: {
    minHeight: Control.height,
    paddingHorizontal: Control.pad,
    borderRadius: Radius.chip,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 14,
  },
  keyInput: { flex: 2 },
  valueInput: { flex: 3 },
  wrap: { textAlignVertical: 'top', paddingVertical: 10 },
  remove: { fontSize: 16, paddingHorizontal: 4 },
  add: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
