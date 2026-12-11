import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { setItemFiling } from '@/db/repositories/assets';
import { RECORD_CLASS_LABELS } from '@/features/records/recordClass';
import { itemTaxRegion, taxTitle } from '@/features/tax/taxRegions';
import { businessUseOf, claimLine, taxLine } from '@/features/tax/taxStatus';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { RECORD_CLASSES, type Asset } from '@/types/asset';

import { editItemParams } from '../form/editFocus';
import { Section } from './Section';

/** How the tax and claim rows read when the owner has recorded nothing. Never an error, and never blocks anything. */
const NOT_RECORDED = 'Not recorded';

/**
 * What the item is, once: reference, serial, place and seller, then the specifications the owner recorded.
 * Anything not recorded is left out rather than listed as empty; the checklist already asks for what matters.
 * Tax is the exception: its rows are always there, reading "Not recorded", so the owner can see where it lives and
 * open it to fill it in. "Move to another file" re-files the item (Work, Personal, School / Kids, Collectible).
 */
export function DetailsSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const region = itemTaxRegion(asset);
  const claim = claimLine(asset);
  const rows: [string, string][] = [
    ['Reference', asset.modelNumber],
    ['Serial number', asset.serialNumber ?? ''],
    ['Location', asset.location],
    ['Bought from', asset.store ?? ''],
    ['Filed as', asset.recordClass ? RECORD_CLASS_LABELS[asset.recordClass] : 'Not filed yet'],
    [taxTitle(region.name), taxLine(asset) || NOT_RECORDED],
    ['Tax deductible / claimable', claim || NOT_RECORDED],
    // A claimable item already states its business use in the row above.
    ['Work use', asset.recordClass === 'work' && !asset.taxClaimable ? `${businessUseOf(asset)}%` : ''],
    ['Replacement cost', asset.replacementValue != null ? formatMoney(asset.replacementValue, asset.currency) : ''],
    ['Worth today (ACV)', asset.actualCashValue != null ? formatMoney(asset.actualCashValue, asset.currency) : ''],
    ...Object.entries(asset.specs),
  ];
  const filled = rows.filter(([, value]) => value.trim() !== '');

  const move = () =>
    Alert.alert('Move to another file', `Where does ${asset.name} belong?`, [
      ...RECORD_CLASSES.filter((value) => value !== asset.recordClass).map((value) => ({
        text: RECORD_CLASS_LABELS[value],
        onPress: () => {
          setItemFiling(db, asset.id, value).then(
            () => haptics.success(),
            (error: unknown) => Alert.alert('Could not move it', error instanceof Error ? error.message : String(error))
          );
        },
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  const editTax = () => router.push({ pathname: '/asset/edit/[id]', params: editItemParams(asset.id, 'tax') });

  return (
    <Section title="Details">
      {filled.map(([label, value]) => (
        <InfoRow key={label} label={label} value={value} />
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel="Edit tax and claim details" onPress={editTax} hitSlop={8}>
        <Text style={[styles.move, { color: colors.accent }]}>EDIT TAX & CLAIM</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={asset.recordClass ? 'Move to another file' : 'File this item'}
        onPress={move}
        hitSlop={8}>
        <Text style={[styles.move, { color: colors.accent }]}>{asset.recordClass ? 'MOVE TO ANOTHER FILE' : 'FILE THIS ITEM'}</Text>
      </Pressable>
    </Section>
  );
}

const styles = StyleSheet.create({
  move: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, paddingTop: 6 },
});
