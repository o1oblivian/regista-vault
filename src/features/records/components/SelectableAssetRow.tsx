import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import type { ReceiptFileState } from '@/domain/records/recordClass';
import { AssetCard } from '@/features/assets/components/AssetCard';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

interface SelectableAssetRowProps {
  asset: Asset;
  isSelected: boolean;
  /** Whether a receipt file is on the device. Only a gap is called out on the row. */
  receipt: ReceiptFileState;
  onToggle: (asset: Asset) => void;
}

/** A row in a Work / Business or School / Kids list. Tap or long-press picks it. Only a missing receipt is called out; the header already counts the rest. A selected row takes a short accent rule and a quiet fill, with no checkbox column. */
function SelectableAssetRowComponent({ asset, isSelected, receipt, onToggle }: SelectableAssetRowProps) {
  const colors = useTheme();

  const toggle = (picked: Asset) => {
    haptics.select();
    onToggle(picked);
  };

  return (
    <View style={[styles.row, isSelected ? { backgroundColor: colors.backgroundSelected } : null]}>
      <View style={[styles.mark, { backgroundColor: isSelected ? colors.accent : 'transparent' }]} />
      <View style={styles.card}>
        <AssetCard asset={asset} selected={isSelected} onPress={toggle} onLongPress={toggle} hideVerified />
        {receipt === 'present' ? null : (
          <Text style={[styles.receipt, { color: receipt === 'missing' ? colors.danger : colors.textMuted }]}>
            {receipt === 'missing' ? 'Receipt file missing' : 'No receipt'}
          </Text>
        )}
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
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    paddingBottom: Spacing.two,
    marginTop: -2,
  },
});
