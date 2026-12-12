import { StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { HEADING_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { standInFor } from '@/features/add/itemPhoto';
import { categoryStandInImage } from '@/features/add/photoChoice';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '@/features/assets/categories';
import { RECORD_CLASS_LABELS } from '@/features/records/recordClass';
import { formatShortDate } from '@/lib/dates';
import { formatMoney, parseMoneyInput } from '@/lib/money';

import type { AssetFormValues } from '../formValues';

/** The item as it will be saved, shown on the last step before the receipt and the save button. */
export function AddItemPreview({ values }: { values: AssetFormValues }) {
  const colors = useTheme();
  const photo = values.photoUri.trim() || standInFor(values.photoUri, categoryStandInImage(values.name, values.category));
  const price = parseMoneyInput(values.purchasePrice);
  const money = price === null ? '' : formatMoney(price, values.currency || 'AUD', true);
  const identity = [values.brand.trim(), values.modelNumber.trim()].filter(Boolean).join(' ');
  const category = values.category === '' ? '' : CATEGORY_LABELS[values.category];
  const filed = values.recordClass === '' ? '' : RECORD_CLASS_LABELS[values.recordClass];
  const lines = [
    identity,
    category,
    values.serialNumber.trim() ? `Serial ${values.serialNumber.trim()}` : '',
    [values.purchaseDate ? formatShortDate(values.purchaseDate) : '', values.store.trim()].filter(Boolean).join(' · '),
    values.warrantyEndDate ? `Warranty to ${formatShortDate(values.warrantyEndDate)}` : '',
    [values.location.trim(), filed].filter(Boolean).join(' · '),
  ].filter(Boolean);

  return (
    <View style={[styles.card, { borderColor: colors.border }]} accessibilityLabel="Item preview">
      <AssetPhoto
        uri={photo}
        icon={values.category === '' ? undefined : CATEGORY_ICONS[values.category]}
        iconSize={22}
        contentFit="contain"
        style={styles.photo}
        accessibilityLabel={values.name.trim() || 'Item photo'}
      />
      <View style={styles.copy}>
        <View style={styles.titleRow}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {values.name.trim() || 'Untitled item'}
          </Text>
          {money ? <Text style={[styles.price, { color: colors.text }]}>{money}</Text> : null}
        </View>
        {lines.map((line) => (
          <Text key={line} style={[styles.line, { color: colors.textSecondary }]} numberOfLines={1}>
            {line}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: Spacing.three,
    alignItems: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: Spacing.three,
  },
  photo: { width: 72, height: 72, borderRadius: 8 },
  copy: { flex: 1, gap: 3, minWidth: 0 },
  titleRow: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  name: { flex: 1, fontFamily: HEADING_FONT, fontSize: 18, lineHeight: 22 },
  price: { ...Typography.tabular, fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 22 },
  line: { fontSize: 13, lineHeight: 18 },
});
