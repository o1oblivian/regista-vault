import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, Typography, useTheme } from '@/core/theme';
import { CATEGORY_ICONS, listProofLabel } from '@/domain/assets/categories';
import { isSampleId } from '@/domain/assets/sampleItems';
import { formatMoney, getActiveCurrency } from '@/lib/money';
import type { Asset } from '@/types/asset';

interface AssetTileProps {
  asset: Asset;
  width: number;
  onPress: (asset: Asset) => void;
}

/** The gallery view of one holding: the photograph, the name, the cost, and a quiet proof word. */
function AssetTileComponent({ asset, width, onPress }: AssetTileProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const currency = asset.currency || getActiveCurrency();
  const proof = isSampleId(asset.id)
    ? 'Sample'
    : asset.listingStatus === 'sold'
      ? 'Sold'
      : asset.listingStatus === 'listed'
        ? 'Listed'
        : listProofLabel(asset.status);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${asset.name}, ${formatMoney(asset.listingStatus === 'sold' ? (asset.soldPrice ?? asset.purchasePrice) : asset.purchasePrice, currency)}${asset.listingStatus === 'sold' ? ', Sold' : asset.listingStatus === 'listed' ? ', Listed' : ''}`}
      android_ripple={ripple}
      onPress={() => onPress(asset)}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.photo, { width, height: Math.round(width * 0.82) }]}>
        <AssetPhoto uri={asset.photoUrl} icon={CATEGORY_ICONS[asset.category]} iconSize={22} style={StyleSheet.absoluteFill} />
      </View>
      <View style={styles.details}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {asset.name}
        </Text>
        <Text style={[styles.price, { color: colors.text }]} numberOfLines={1}>
          {formatMoney(asset.listingStatus === 'sold' ? (asset.soldPrice ?? asset.purchasePrice) : asset.purchasePrice, currency, true)}
        </Text>
        {proof ? (
          <Text style={[styles.proof, { color: asset.listingStatus === 'sold' ? colors.danger : colors.textMuted }]} numberOfLines={1}>
            {proof}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export const AssetTile = memo(AssetTileComponent);

const styles = StyleSheet.create({
  photo: { overflow: 'hidden' },
  details: { gap: 2, paddingTop: 8, paddingBottom: 2 },
  title: { fontFamily: HEADING_FONT, fontSize: 13, lineHeight: 17 },
  price: { fontFamily: HEADING_FONT, ...Typography.tabular, fontSize: 13, letterSpacing: 0.2 },
  proof: { fontSize: 11, lineHeight: 15 },
});
