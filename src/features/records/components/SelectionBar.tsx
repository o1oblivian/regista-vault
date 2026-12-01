import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';

interface SelectionBarProps {
  selectedCount: number;
  /** How many of the visible items have a receipt, offered as a one-tap pick. */
  receiptCount: number;
  onSelectWithReceipts: () => void;
  onClear: () => void;
  onCreate: () => void;
}

/** Pinned to the bottom while picking: the count, two quick picks, and the button that opens the export sheet. */
export function SelectionBar({ selectedCount, receiptCount, onSelectWithReceipts, onClear, onCreate }: SelectionBarProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.three) },
      ]}>
      <View style={styles.actions}>
        <Text style={[styles.count, { color: colors.text }]}>{selectedCount} selected</Text>
        <View style={styles.links}>
          <Pressable accessibilityRole="button" hitSlop={8} disabled={receiptCount === 0} onPress={onSelectWithReceipts}>
            <Text style={[styles.link, { color: receiptCount === 0 ? colors.textMuted : colors.text }]}>All with receipts</Text>
          </Pressable>
          <Pressable accessibilityRole="button" hitSlop={8} disabled={selectedCount === 0} onPress={onClear}>
            <Text style={[styles.link, { color: selectedCount === 0 ? colors.textMuted : colors.text }]}>Clear</Text>
          </Pressable>
        </View>
      </View>
      <PrimaryButton label="Preview & Export Records Pack" onPress={onCreate} disabled={selectedCount === 0} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: Spacing.three,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase' },
  links: { flexDirection: 'row', gap: Spacing.three },
  link: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', textDecorationLine: 'underline' },
});
