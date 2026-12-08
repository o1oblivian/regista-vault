import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { AssetCard } from '@/features/assets/components/AssetCard';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

interface SelectableAssetRowProps {
  asset: Asset;
  isSelected: boolean;
  hasReceipt: boolean;
  onToggle: (asset: Asset) => void;
}

/** A work row. Tap or long-press picks it. A selected row takes a short accent rule and a quiet fill, with no checkbox column. */
function SelectableAssetRowComponent({ asset, isSelected, hasReceipt, onToggle }: SelectableAssetRowProps) {
  const colors = useTheme();

  const toggle = (picked: Asset) => {
    haptics.select();
    onToggle(picked);
  };

  return (
    <View style={[styles.row, isSelected ? { backgroundColor: colors.backgroundSelected } : null]}>
      <View style={[styles.mark, { backgroundColor: isSelected ? colors.accent : 'transparent' }]} />
      <View style={styles.card}>
        <AssetCard asset={asset} selected={isSelected} onPress={toggle} onLongPress={toggle} />
        <Text style={[styles.receipt, { color: colors.textMuted }]}>{hasReceipt ? 'Receipt on file' : 'No receipt on file'}</Text>
      </View>
    </View>
  );
}

export const SelectableAssetRow = memo(SelectableAssetRowComponent);

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  mark: { width: 3 },
  card: { flex: 1, paddingHorizontal: Spacing.three },
  receipt: {
    fontFamily: LABEL_FONT,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    paddingBottom: Spacing.two,
    marginTop: -2,
  },
});
