import { SymbolView } from 'expo-symbols';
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

/** The register row while picking items: a square tick on the left, the usual card, and whether a receipt is on file. */
function SelectableAssetRowComponent({ asset, isSelected, hasReceipt, onToggle }: SelectableAssetRowProps) {
  const colors = useTheme();

  const toggle = (picked: Asset) => {
    haptics.select();
    onToggle(picked);
  };

  return (
    <View style={styles.row} accessibilityState={{ selected: isSelected }}>
      <View
        pointerEvents="none"
        style={[styles.box, { borderColor: isSelected ? colors.accent : colors.text, backgroundColor: isSelected ? colors.accent : 'transparent' }]}>
        {isSelected ? <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={colors.onBrand} size={12} /> : null}
      </View>
      <View style={styles.card}>
        <AssetCard asset={asset} onPress={toggle} />
        <Text style={[styles.receipt, { color: colors.textMuted }]}>{hasReceipt ? 'Receipt on file' : 'No receipt on file'}</Text>
      </View>
    </View>
  );
}

export const SelectableAssetRow = memo(SelectableAssetRowComponent);

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: Spacing.three },
  box: { width: 20, height: 20, borderWidth: 1, marginTop: 28, alignItems: 'center', justifyContent: 'center' },
  card: { flex: 1 },
  receipt: {
    fontFamily: LABEL_FONT,
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    paddingHorizontal: 0,
    paddingBottom: 14,
    marginTop: -6,
  },
});
