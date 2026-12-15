import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, useTheme } from '@/core/theme';

import { quickSaveNote } from '../quickSave';

interface QuickSaveBarProps {
  commercial: boolean;
  loading: boolean;
  onQuickSave: () => void;
}

/**
 * Pinned above Back / Next, so it is in view without scrolling. Offered once a scan or an online search has filled
 * the item in: it saves now and leaves the receipt, price and warranty for the item's own page.
 */
export function QuickSaveBar({ commercial, loading, onQuickSave }: QuickSaveBarProps) {
  const colors = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: colors.backgroundElement, borderTopColor: colors.border }]}>
      <Text style={[styles.note, { color: colors.textSecondary }]}>{quickSaveNote(commercial)}</Text>
      <PrimaryButton label="Quick save" variant="secondary" onPress={onQuickSave} loading={loading} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  note: { flex: 1, fontSize: 12, lineHeight: 17 },
  button: { minWidth: 124 },
});
