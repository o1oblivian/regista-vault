import { router } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { InfoRow } from '@/components/InfoRow';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { useCanEditItem } from '@/db/hooks';
import { WORK_SPEC, workSpec } from '@/domain/assets/workRecord';
import { RECORD_CLASS_LABELS, isPackClass, shareHeading } from '@/domain/records/recordClass';
import { itemTaxRegion, taxTitle } from '@/domain/tax/taxRegions';
import { sourceUrlFromSpecs } from '@/domain/stores/badge';
import { resolveStoreName } from '@/features/assets/logic/retailers';
import { RetailerBadge } from '@/features/assets/form/components/RetailerBadge';
import { scheduleFigures } from '@/features/records/pack/accountantSchedule';
import { businessUseOf, claimLine, taxLine } from '@/features/tax/taxStatus';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

import { editItemParams } from '../form/editFocus';
import { Section } from './Section';

/** How the tax and claim rows read when the owner has recorded nothing. Never an error, and never blocks anything. */
const NOT_RECORDED = 'Not recorded';

/**
 * What the item is, once: reference, serial, place and seller, then the specifications the owner recorded.
 * Anything not recorded is left out rather than listed as empty; the checklist already asks for what matters.
 * Tax is the exception: its rows are always there, reading "Not recorded", so the owner can see where it lives and
 * open it to fill it in. Which file it belongs to is changed in that same tax and claim editor.
 */
export function DetailsSection({ asset }: { asset: Asset }) {
  const colors = useTheme();
  const canEdit = useCanEditItem(asset);
  const region = itemTaxRegion(asset);
  const claim = claimLine(asset);
  const work = asset.recordClass === 'work';
  const figures = work ? scheduleFigures(asset) : null;
  const moneyCurrency = asset.originalCurrency ?? asset.currency;
  const sourceUrl = sourceUrlFromSpecs(asset.specs);
  const boughtFrom = resolveStoreName(asset.store ?? '', sourceUrl);
  const depreciation = work ? workSpec(asset.specs, WORK_SPEC.depreciation) || figures?.classification || '' : '';
  const rows: [string, string][] = [
    ['Reference', asset.modelNumber],
    ['Serial number', asset.serialNumber ?? ''],
    ['Location', asset.location],
    ['Bought from', boughtFrom],
    ['Filed as', asset.recordClass ? RECORD_CLASS_LABELS[asset.recordClass] : 'Not filed yet'],
    [taxTitle(region.name), taxLine(asset) || NOT_RECORDED],
    ['Tax deductible / claimable', claim || NOT_RECORDED],
    ['Ex-GST cost', figures ? formatMoney(figures.exGstCents / 100, moneyCurrency) : ''],
    ['GST claimable', figures ? (asset.taxClaimable ? formatMoney(figures.gstCreditCents / 100, moneyCurrency) : 'Not claimed') : ''],
    ['Depreciation', depreciation],
    // A claimable item already states its share of use in the row above.
    [shareHeading(asset.recordClass), isPackClass(asset.recordClass) && !asset.taxClaimable ? `${businessUseOf(asset)}%` : ''],
    ['Replacement cost', asset.replacementValue != null ? formatMoney(asset.replacementValue, asset.currency) : ''],
    ['Worth today (ACV)', asset.actualCashValue != null ? formatMoney(asset.actualCashValue, asset.currency) : ''],
    ...Object.entries(asset.specs).filter(([key]) => !work || key.trim().toLowerCase() !== WORK_SPEC.depreciation.toLowerCase()),
  ];
  const filled = rows.filter(([, value]) => value.trim() !== '');

  const editTax = () => router.push({ pathname: '/asset/edit/[id]', params: editItemParams(asset.id, 'tax') });

  return (
    <Section title="Details">
      {filled.map(([label, value]) => (
        <InfoRow
          key={label}
          label={label}
          value={value}
          leading={
            label === 'Bought from' && value !== '' ? <RetailerBadge store={value} source={sourceUrl} size={18} /> : undefined
          }
        />
      ))}
      {canEdit ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Edit tax and claim details" onPress={editTax} hitSlop={LINK_HIT_SLOP}>
          <Text style={[styles.move, { color: colors.accent }]}>EDIT TAX & CLAIM</Text>
        </Pressable>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  move: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6, paddingTop: 6 },
});
