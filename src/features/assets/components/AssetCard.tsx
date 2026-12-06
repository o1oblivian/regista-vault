import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { HEADING_FONT, Spacing, subtleAccent, Typography, useTheme, useThemeScheme } from '@/core/theme';
import { daysUntil, formatShortDate } from '@/lib/dates';
import { formatMoney, getActiveCurrency } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { STATUS_CAPSULE_LABELS } from '../categories';
import { ledgerItemTitle, ledgerMeta } from '../logic/ledgerLine';
import { describeWarranty } from '../logic/warrantyCountdown';

interface AssetCardProps {
  asset: Asset;
  onPress: (asset: Asset) => void;
}

/**
 * One holding: a small photograph, the item, the identifying line, and the cost on a tabular column.
 * The brand lives on the lower line, with the date and proof. Red is used only when the warranty has already lapsed.
 */
function AssetCardComponent({ asset, onPress }: AssetCardProps) {
  const colors = useTheme();
  const scheme = useThemeScheme();
  const currency = asset.currency || getActiveCurrency();
  const price = formatMoney(asset.purchasePrice, currency, true);
  const expired = describeWarranty(daysUntil(asset.warrantyEndDate)).tone === 'danger';
  const title = ledgerItemTitle(asset.name, asset.brand);
  const meta = ledgerMeta({
    brand: asset.brand,
    modelNumber: asset.modelNumber,
    title,
    date: formatShortDate(asset.purchaseDate),
    status: STATUS_CAPSULE_LABELS[asset.status],
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${meta}${expired ? ', Warranty expired' : ''}, ${price}`}
      onPress={() => onPress(asset)}
      style={({ pressed }) => [styles.row, { borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <AssetPhoto uri={asset.photoUrl} style={[styles.thumb, { backgroundColor: colors.backgroundElement }]} />
      <View style={styles.names}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.meta, { color: subtleAccent(colors.accent, scheme) }]} numberOfLines={1}>
          {meta}
          {expired ? <Text style={{ color: colors.danger }}> · Warranty expired</Text> : null}
        </Text>
      </View>
      <Text style={[styles.amount, { color: colors.text }]}>{price}</Text>
    </Pressable>
  );
}

export const AssetCard = memo(AssetCardComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  thumb: { width: 44, height: 44 },
  names: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: HEADING_FONT, fontSize: 15, lineHeight: 20 },
  meta: { fontSize: 12, lineHeight: 16 },
  amount: { ...Typography.tabular, fontFamily: HEADING_FONT, fontSize: 15, letterSpacing: 0.2 },
});
