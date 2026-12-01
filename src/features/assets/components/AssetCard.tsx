import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Card } from '@/components/Card';
import { RedRule } from '@/components/RedRule';
import { ToneBadge } from '@/components/ToneBadge';
import { HEADING_FONT, Radius, Typography, useTheme } from '@/core/theme';
import { getActiveCurrency, formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { kindLabel } from '@/features/registry/registry';
import { STATUS_CAPSULE_LABELS } from '../categories';
import { WarrantyBadge } from './WarrantyBadge';

const STATUS_TONE = { verified: 'success', partial: 'warning', unverified: 'danger' } as const;

interface AssetCardProps {
  asset: Asset;
  onPress: (asset: Asset) => void;
}

/**
 * One item of the collection, laid out like a product row: a square photo on pale grey, the name in tracked
 * capitals over a short red rule, the kind in italic serif, the price, then proof and warranty as plain text.
 * No box: a single hairline under the row separates it from the next.
 */
function AssetCardComponent({ asset, onPress }: AssetCardProps) {
  const colors = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={asset.name}
      onPress={() => onPress(asset)}
      style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      <Card style={styles.card}>
        <View style={[styles.photoFrame, { backgroundColor: colors.backgroundSelected }]}>
          <AssetPhoto uri={asset.photoUrl} style={StyleSheet.absoluteFill} />
        </View>

        <View style={styles.details}>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {asset.name}
          </Text>
          <RedRule style={styles.rule} />
          <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
            {`${kindLabel(asset)} · ${asset.modelNumber}`}
          </Text>

          <Text style={[styles.price, { color: colors.text }]} numberOfLines={1}>
            {formatMoney(asset.purchasePrice, asset.currency || getActiveCurrency(), true)}
          </Text>

          <View style={styles.chips}>
            <ToneBadge label={STATUS_CAPSULE_LABELS[asset.status]} tone={STATUS_TONE[asset.status]} />
            <WarrantyBadge warrantyEndDate={asset.warrantyEndDate} />
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

export const AssetCard = memo(AssetCardComponent);

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 16, paddingVertical: 18, paddingHorizontal: 16 },
  photoFrame: {
    width: 108,
    height: 108,
    borderRadius: Radius.chip,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  details: { flex: 1, minWidth: 0, gap: 4, paddingVertical: 2 },
  title: { fontFamily: HEADING_FONT, fontSize: 12, lineHeight: 18, letterSpacing: 1.2, textTransform: 'uppercase' },
  rule: { marginVertical: 2 },
  subtitle: { ...Typography.serif, fontSize: 15 },
  chips: { flexDirection: 'column', alignItems: 'flex-start', gap: 4, marginTop: 4 },
  price: { fontFamily: HEADING_FONT, ...Typography.tabular, fontSize: 16, letterSpacing: 1, marginTop: 2 },
});
