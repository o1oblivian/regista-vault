import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, useTheme } from '@/core/theme';
import type { RecordClass } from '@/types/asset';

import { ChoiceChips, type ChoiceOption } from '../components/ChoiceChips';
import { quickSaveNote } from '../quickSave';

interface QuickSaveBarProps {
  /** How the item will be filed. A Commercial plan has one choice, so it gets no chips. */
  filedAs: RecordClass;
  fileChoices: readonly ChoiceOption<RecordClass>[];
  onFile: (recordClass: RecordClass) => void;
  loading: boolean;
  onQuickSave: () => void;
}

/**
 * Pinned above Back / Next, so it is in view without scrolling. Offered once a scan or an online search has filled
 * the item in: it saves now and leaves the receipt, price and warranty for the item's own page. The one choice that
 * cannot be fixed with a tap afterwards, how it is filed, is made here on one swipeable line.
 */
export function QuickSaveBar({ filedAs, fileChoices, onFile, loading, onQuickSave }: QuickSaveBarProps) {
  const colors = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: colors.backgroundElement, borderTopColor: colors.border }]}>
      {fileChoices.length > 1 ? <ChoiceChips options={fileChoices} selected={filedAs} onSelect={onFile} scrollable /> : null}
      <View style={styles.row}>
        <Text style={[styles.note, { color: colors.textSecondary }]}>{quickSaveNote(filedAs)}</Text>
        <PrimaryButton label="Quick save" variant="secondary" onPress={onQuickSave} loading={loading} style={styles.button} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: Spacing.two,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  note: { flex: 1, fontSize: 12, lineHeight: 17 },
  button: { minWidth: 124 },
});
