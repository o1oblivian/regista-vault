import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { CategoryPill } from '@/features/assets/components/CategoryPill';
import { labelCodeCandidates } from '@/features/scan/label/codes';

export type LabelCodeField = 'modelNumber' | 'serialNumber' | 'batch';

interface LabelCodeChipsProps {
  /** The text read from the label in the scan. */
  labelText: string;
  /** Every number already in the form, so only codes that are still unplaced are offered. */
  taken: readonly string[];
  onUse: (field: LabelCodeField, code: string) => void;
}

/**
 * The codes the label printed that the scan could not place with confidence. A tap picks where one belongs, so an
 * unusual label is finished in two taps rather than retyped. Nothing shows when every code has a home already.
 */
export function LabelCodeChips({ labelText, taken, onUse }: LabelCodeChipsProps) {
  const colors = useTheme();
  const codes = labelCodeCandidates(labelText, taken);
  if (codes.length === 0) return null;

  const choose = (code: string) =>
    Alert.alert(code, 'Where does this number belong?', [
      { text: 'Model number', onPress: () => onUse('modelNumber', code) },
      { text: 'Serial number', onPress: () => onUse('serialNumber', code) },
      { text: 'Batch or PO', onPress: () => onUse('batch', code) },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <View style={styles.block}>
      <Text style={[styles.title, { color: colors.textSecondary }]}>Also read from the label. Tap one to use it.</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {codes.map((code) => (
          <CategoryPill key={code} label={code} isSelected={false} onPress={() => choose(code)} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  title: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
});
