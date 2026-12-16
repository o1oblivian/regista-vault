import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { TAX_REGIONS, regionLabel, taxRegionFor, taxTitle } from '@/domain/tax/taxRegions';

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
  priceTax: PriceTaxMode | '';
  onTaxMode: (mode: PriceTaxMode) => void;
  /** The add flow follows the country in Settings. Edit can still switch the tax country for one item. */
  allowRegionChange?: boolean;
  /** The add flow only offers tax inside the price or on top. Edit can still show a receipt that left tax off. */
  allowHidden?: boolean;
}

/**
 * The price the owner paid, and the tax on the receipt: which country's tax it is (the one that follows the
 * currency chosen in Settings, unless the owner changes it for this item), whether it sits inside the price, and
 * the amount. Choosing included or on top fills the usual rate for that country. The figure stays editable.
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
  priceTax,
  onTaxMode,
  allowRegionChange = true,
  allowHidden = true,
}: PriceTaxFieldsProps) {
  const colors = useTheme();
  const [choosing, setChoosing] = useState(false);
  const regionCode = taxRegion === '' ? currency : taxRegion;
  const region = taxRegionFor(regionCode);
  const tax = region.name;
  // An amount read from the receipt shows even before the owner says whether it sits inside the price.
  const showAmount = priceTax === 'included' || priceTax === 'extra' || gstPaid.trim() !== '';
  const overridden = taxRegion !== '' && taxRegion !== currency;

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
          <Text style={[styles.title, { color: colors.text }]}>{taxTitle(tax)} on the receipt</Text>
          <InfoButton info={taxInfo(regionCode)} label={`About ${tax}`} />
        </View>
        <View style={styles.regionRow}>
          <Text style={[styles.region, { color: colors.textSecondary }]} numberOfLines={1}>
            {region.country === '' ? 'Tax for this item' : `Tax for ${regionLabel(region)}`}
            {overridden ? ' (changed for this item)' : ''}
          </Text>
          {allowRegionChange ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={choosing ? 'Close country list' : 'Change the country whose tax applies'}
              hitSlop={10}
              onPress={() => setChoosing((open) => !open)}>
              <Text style={[styles.change, { color: colors.accent }]}>{choosing ? 'DONE' : 'CHANGE'}</Text>
            </Pressable>
          ) : null}
        </View>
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
          <FormField
            label={`${taxTitle(tax)} amount`}
            value={gstPaid}
            onChangeText={onGst}
            error={gstError}
            keyboardType="decimal-pad"
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 16 },
  regionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.three },
  region: { flex: 1, fontSize: 13 },
  change: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6 },
  hint: { fontSize: 13, lineHeight: 18 },
});
