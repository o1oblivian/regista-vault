import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/primary-button';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';

interface SelectionBarProps {
  selectedCount: number;
  /** How many of the visible items have a receipt, offered as a one-tap pick. */
  receiptCount: number;
  onSelectWithReceipts: () => void;
  onClear: () => void;
  onCreate: () => void;
}

/**
 * Sits in the list column, directly above the tab bar. The tab bar already keeps the home-indicator inset,
 * so this bar does not add it again.
 */
export function SelectionBar({ selectedCount, receiptCount, onSelectWithReceipts, onClear, onCreate }: SelectionBarProps) {
  const colors = useTheme();

  return (
    <View style={[styles.bar, { backgroundColor: colors.background, borderTopColor: colors.border }]}>
      <View style={styles.actions}>
        <Text style={[styles.count, { color: colors.text }]}>{selectedCount} selected</Text>
        <View style={styles.links}>
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} disabled={receiptCount === 0} onPress={onSelectWithReceipts}>
            <Text style={[styles.link, { color: receiptCount === 0 ? colors.textMuted : colors.text }]}>All with receipts</Text>
          </Pressable>
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} disabled={selectedCount === 0} onPress={onClear}>
            <Text style={[styles.link, { color: selectedCount === 0 ? colors.textMuted : colors.text }]}>Clear</Text>
          </Pressable>
        </View>
      </View>
      {selectedCount === 0 ? (
        // Nothing picked: an outlined, plainly readable prompt rather than a dimmed red block.
        <PrimaryButton label="Select items to export" variant="secondary" onPress={onCreate} disabled />
      ) : (
        <PrimaryButton label="Preview & Export Records Pack" onPress={onCreate} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    gap: Spacing.two,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase' },
  links: { flexDirection: 'row', gap: Spacing.three },
  link: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', textDecorationLine: 'underline' },
});
