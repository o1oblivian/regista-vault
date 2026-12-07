import { StyleSheet, Text, View } from 'react-native';

import { Spacing, useTheme } from '@/core/theme';
import { taxName } from '@/features/assets/form/locationPlaces';

import type { PriceTaxMode } from '../formValues';
import { ChoiceChips } from './ChoiceChips';
import { FormField } from './FormField';

interface PriceTaxFieldsProps {
  currency: string;
  price?: string;
  onPrice?: (value: string) => void;
  priceError?: string;
  gstPaid: string;
  onGst: (value: string) => void;
  gstError?: string;
  priceTax: PriceTaxMode | '';
  onTaxMode: (mode: PriceTaxMode) => void;
  /** Household ledgers record the price only. The tax lines are on a Commercial plan. */
  showTax?: boolean;
}

/** The price the owner paid, and whether the receipt's tax sits inside it. Nothing here is calculated. */
export function PriceTaxFields({
  currency,
  price,
  onPrice,
  priceError,
  gstPaid,
  onGst,
  gstError,
  priceTax,
  onTaxMode,
  showTax = true,
}: PriceTaxFieldsProps) {
  const colors = useTheme();
  const tax = taxName(currency);
  const showAmount = priceTax === 'included' || priceTax === 'extra';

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
      {showTax ? (
        <View style={styles.block}>
          <Text style={[styles.title, { color: colors.text }]}>{tax} on the receipt</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Say whether the price includes {tax}, or the receipt adds it on top. Leave the amount blank if it is not printed. Regista does not work it out.
          </Text>
          <ChoiceChips
            options={[
              { value: 'included', label: `${tax} included` },
              { value: 'extra', label: `${tax} on top` },
              { value: 'hidden', label: 'Not shown' },
            ]}
            selected={priceTax === '' ? undefined : priceTax}
            onSelect={onTaxMode}
          />
          {showAmount ? (
            <FormField
              label={`${tax} amount on the receipt (optional)`}
              value={gstPaid}
              onChangeText={onGst}
              error={gstError}
              keyboardType="decimal-pad"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.three },
  title: { fontSize: 16 },
  hint: { fontSize: 13, lineHeight: 18 },
});
