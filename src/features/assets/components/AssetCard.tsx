import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, subtleAccent, Typography, useTheme, useThemeScheme } from '@/core/theme';
import { CATEGORY_ICONS, listProofLabel } from '@/domain/assets/categories';
import { isSampleId } from '@/domain/assets/sampleItems';
import { daysUntil, formatShortDate } from '@/lib/dates';
import { formatMoney, getActiveCurrency } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { ledgerItemTitle, ledgerMeta } from '../logic/ledgerLine';
import { describeWarranty } from '../logic/warrantyCountdown';
import { SamplePill } from './SamplePill';

interface AssetCardProps {
  asset: Asset;
  onPress: (asset: Asset) => void;
  /** Also selects the row. Used by Work records, where a long press picks the item the same way a tap does. */
  onLongPress?: (asset: Asset) => void;
  /** Announces the row as selected. The caller draws the highlight. */
  selected?: boolean;
  /** Leaves out the word Verified. For lists where every row is verified and the word only crowds the date. Other statuses still show. */
  hideVerified?: boolean;
}

/**
 * One holding: a small photograph, the item, the identifying line, and the cost on a tabular column.
 * The brand lives on the lower line, with the date and proof. Red is used only when the warranty has already lapsed.
 */
function AssetCardComponent({ asset, onPress, onLongPress, selected, hideVerified }: AssetCardProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const scheme = useThemeScheme();
  const ripple = useRipple();
  const currency = asset.currency || getActiveCurrency();
  const price = formatMoney(asset.listingStatus === 'sold' ? (asset.soldPrice ?? asset.purchasePrice) : asset.purchasePrice, currency, true);
  const holding = asset.listingStatus === 'sold' ? t('assets.sold') : asset.listingStatus === 'listed' ? t('assets.listed') : '';
  const expired = describeWarranty(daysUntil(asset.warrantyEndDate)).tone === 'danger';
  const sample = isSampleId(asset.id);
  const warrantyExpired = t('assets.warrantyExpired');
  const sampleItem = t('assets.sampleItem');
  const title = ledgerItemTitle(asset.name, asset.brand);
  const meta = ledgerMeta({
    brand: asset.brand,
    modelNumber: asset.modelNumber,
    title,
    date: formatShortDate(asset.purchaseDate),
    status: listProofLabel(asset.status, hideVerified) === 'Partial proof' ? t('assets.partialProof') : listProofLabel(asset.status, hideVerified),
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={`${title}, ${meta}${holding ? `, ${holding}` : ''}${expired ? `, ${warrantyExpired}` : ''}${sample ? `, ${sampleItem}` : ''}, ${price}`}
      android_ripple={ripple}
      onPress={() => onPress(asset)}
      onLongPress={onLongPress ? () => onLongPress(asset) : undefined}
      style={({ pressed }) => [styles.row, { borderTopColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
      <AssetPhoto uri={asset.photoUrl} icon={CATEGORY_ICONS[asset.category]} iconSize={18} style={styles.thumb} />
      <View style={styles.names}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.meta, { color: subtleAccent(colors.accent, scheme) }]} numberOfLines={1}>
          {meta}
          {holding ? (
            <Text style={{ color: asset.listingStatus === 'sold' ? colors.danger : colors.text }}>{` · ${holding}`}</Text>
          ) : null}
          {expired ? <Text style={{ color: colors.danger }}>{` · ${warrantyExpired}`}</Text> : null}
        </Text>
      </View>
      <View style={styles.end}>
        <Text style={[styles.amount, { color: colors.text }]}>{price}</Text>
        {sample ? <SamplePill /> : null}
      </View>
    </Pressable>
  );
}

export const AssetCard = memo(AssetCardComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  thumb: { width: 44, height: 44 },
  names: { flex: 1, minWidth: 0, gap: 1 },
  end: { alignItems: 'flex-end', gap: 4 },
  name: { fontFamily: HEADING_FONT, fontSize: 14, lineHeight: 18 },
  meta: { fontSize: 12, lineHeight: 16 },
  amount: { ...Typography.tabular, fontFamily: HEADING_FONT, fontSize: 14, letterSpacing: 0.2 },
});
