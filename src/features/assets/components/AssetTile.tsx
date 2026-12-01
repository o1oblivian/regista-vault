import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { RedRule } from '@/components/RedRule';
import { ToneBadge } from '@/components/ToneBadge';
import { HEADING_FONT, Typography, useTheme } from '@/core/theme';
import { getActiveCurrency, formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { STATUS_CAPSULE_LABELS } from '../categories';

const STATUS_TONE = { verified: 'success', partial: 'warning', unverified: 'danger' } as const;

interface AssetTileProps {
  asset: Asset;
  width: number;
  onPress: (asset: Asset) => void;
}

/** The tile view of one item: a square photo, the name in tracked capitals, a red rule, the price and the proof. */
function AssetTileComponent({ asset, width, onPress }: AssetTileProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={asset.name}
      onPress={() => onPress(asset)}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.photo, { width, height: width, backgroundColor: colors.backgroundSelected }]}>
        <AssetPhoto uri={asset.photoUrl} style={StyleSheet.absoluteFill} />
      </View>
      <View style={styles.details}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {asset.name}
        </Text>
        <RedRule style={styles.rule} />
        <Text style={[styles.price, { color: colors.text }]} numberOfLines={1}>
          {formatMoney(asset.purchasePrice, asset.currency || getActiveCurrency(), true)}
        </Text>
        <ToneBadge label={STATUS_CAPSULE_LABELS[asset.status]} tone={STATUS_TONE[asset.status]} variant="micro" />
      </View>
    </Pressable>
  );
}

export const AssetTile = memo(AssetTileComponent);

const styles = StyleSheet.create({
  photo: { overflow: 'hidden' },
  details: { gap: 4, paddingTop: 10, paddingBottom: 6 },
  title: { fontFamily: HEADING_FONT, fontSize: 11, lineHeight: 16, letterSpacing: 1.2, textTransform: 'uppercase' },
  rule: { marginVertical: 2 },
  price: { fontFamily: HEADING_FONT, ...Typography.tabular, fontSize: 14, letterSpacing: 1 },
});
