import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useTaxRateOverrides } from '@/db/hooks';
import { formatTaxRate, parseTaxRate, resolvedTaxRate, taxFigures, taxPresetFor } from '@/domain/tax/taxPresets';
import { TAX_REGIONS, regionLabel, taxRegionFor } from '@/domain/tax/taxRegions';
import { parseMoneyInput } from '@/lib/money';

import { taxInfo } from '../fieldInfo';
import type { PriceTaxMode } from '../formValues';
import { ChoiceChips } from './ChoiceChips';
import { FormField } from './FormField';
import { InfoButton } from './InfoButton';

interface PriceTaxFieldsProps {
  currency: string;
  price?: string;
  onPrice?: (value: string) => void;
  priceError?: string;
  /** The country whose tax applies, as a currency code, or '' to follow the currency. */
  taxRegion: string;
  onTaxRegion: (code: string) => void;
  gstPaid: string;
  onGst: (value: string) => void;
  gstError?: string;
  taxRate: string;
  onTaxRate: (value: string) => void;
  rateError?: string;
  priceTax: PriceTaxMode | '';
  onTaxMode: (mode: PriceTaxMode) => void;
  /** The add flow follows the country in Settings. Edit can still switch the tax country for one item. */
  allowRegionChange?: boolean;
  /** The add flow only offers tax inside the price or on top. Edit can still show a receipt that left tax off. */
  allowHidden?: boolean;
}

/**
 * The price the owner paid, and the tax on the receipt. The country default fills the label, the rate, and
 * whether the tax sits inside the price. The rate and the amount stay editable.
 */
export function PriceTaxFields({
  currency,
  price,
  onPrice,
  priceError,
  taxRegion,
  onTaxRegion,
  gstPaid,
  onGst,
  gstError,
  taxRate,
  onTaxRate,
  rateError,
  priceTax,
  onTaxMode,
  allowRegionChange = true,
  allowHidden = true,
}: PriceTaxFieldsProps) {
  const colors = useTheme();
  const { data: rateOverrides } = useTaxRateOverrides();
  const [choosing, setChoosing] = useState(false);
  const regionCode = taxRegion === '' ? currency : taxRegion;
  const region = taxRegionFor(regionCode);
  const preset = taxPresetFor(regionCode);
  const tax = preset.label === 'Tax' ? region.name : preset.label;
  const defaultRate = formatTaxRate(resolvedTaxRate(regionCode, rateOverrides ?? {}));
  const usingDefault = parseTaxRate(taxRate) === parseTaxRate(defaultRate);
  const savedRate = rateOverrides?.[preset.currency || regionCode];
  const fromSettings = savedRate !== undefined && savedRate !== preset.rate;
  const rateHint = usingDefault
    ? fromSettings
      ? 'Pre-filled saved default. You can edit this rate.'
      : `Pre-filled ${region.country === '' ? 'country' : region.country} default. You can edit this rate.`
    : 'You can edit this rate. The tax amount updates with it.';
  const showAmount = priceTax === 'included' || priceTax === 'extra' || gstPaid.trim() !== '' || taxRate.trim() !== '';
  const overridden = taxRegion !== '' && taxRegion !== currency;
  const rate = parseTaxRate(taxRate);
  const figures =
    price && rate !== null && (priceTax === 'included' || priceTax === 'extra')
      ? taxFigures(price, rate, priceTax === 'included')
      : null;
  const subtotal = subtotalFor(price, gstPaid, priceTax, figures?.subtotal);

  return (
    <View style={styles.block}>
      {price !== undefined && onPrice ? (
        <FormField
          label={`Price paid (${currency})`}
          value={price}
          onChangeText={onPrice}
          error={priceError}
          keyboardType="decimal-pad"
        />
      ) : null}
      <View style={styles.block}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.textSecondary }]}>{tax} on the receipt</Text>
          <InfoButton info={taxInfo(regionCode)} label={`About ${tax}`} />
        </View>
        {allowRegionChange ? (
          <View style={styles.regionRow}>
            <Text style={[styles.region, { color: colors.textSecondary }]} numberOfLines={1}>
              {region.country === '' ? 'Tax for this item' : `Tax for ${regionLabel(region)}`}
              {overridden ? ' (changed for this item)' : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={choosing ? 'Close country list' : 'Change the country whose tax applies'}
              hitSlop={10}
              onPress={() => setChoosing((open) => !open)}>
              <Text style={[styles.change, { color: colors.accent }]}>{choosing ? 'DONE' : 'CHANGE'}</Text>
            </Pressable>
          </View>
        ) : null}
        {allowRegionChange && choosing ? (
          <View style={styles.block}>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              This follows the country chosen in Settings. Pick another only if this item was bought under a different tax.
            </Text>
            <ChoiceChips
              options={TAX_REGIONS.map((entry) => ({ value: entry.code, label: entry.country }))}
              selected={regionCode}
              onSelect={(code) => {
                onTaxRegion(code === currency ? '' : code);
                setChoosing(false);
              }}
            />
          </View>
        ) : null}
        <ChoiceChips
          options={[
            { value: 'included', label: `${tax} included` },
            { value: 'extra', label: `${tax} on top` },
            ...(allowHidden ? [{ value: 'hidden' as const, label: 'Not shown' }] : []),
          ]}
          selected={priceTax === '' ? undefined : priceTax}
          onSelect={onTaxMode}
          wrap
          columns={2}
        />
        {showAmount ? (
          <>
            <FormField
              label={usingDefault ? `${tax} rate (%) · pre-filled` : `${tax} rate (%)`}
              value={taxRate}
              onChangeText={onTaxRate}
              error={rateError}
              keyboardType="decimal-pad"
              editable
              accessibilityHint={rateHint}
            />
            <FormField
              label={`${tax} amount`}
              value={gstPaid}
              onChangeText={onGst}
              error={gstError}
              keyboardType="decimal-pad"
            />
            {subtotal ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Subtotal {currency} {subtotal}
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
}

/** The ex-tax amount. A typed tax wins over the rate, so editing either figure updates the subtotal. */
function subtotalFor(
  price: string | undefined,
  gstPaid: string,
  priceTax: PriceTaxMode | '',
  fromRate: string | undefined
): string | null {
  const paid = price ? parseMoneyInput(price) : null;
  const tax = parseMoneyInput(gstPaid);
  if (paid !== null && paid > 0 && tax !== null && tax >= 0) {
    if (priceTax === 'included' && tax < paid) return (Math.round((paid - tax) * 100) / 100).toFixed(2);
    if (priceTax === 'extra') return paid.toFixed(2);
  }
  return fromRate ?? null;
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  regionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  region: { flex: 1, fontSize: 13 },
  change: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6 },
  hint: { fontSize: 13, lineHeight: 18 },
});
