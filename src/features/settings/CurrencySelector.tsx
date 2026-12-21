import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, Spacing, useTheme } from '@/core/theme';
import { useCurrency, useRatesDate, useTaxRateOverrides } from '@/db/hooks';
import { changeCurrency } from '@/db/repositories/currency';
import { setTaxRateOverride } from '@/db/repositories/preferences';
import { formatTaxRate, parseTaxRate, resolvedTaxRate, taxPresetFor } from '@/domain/tax/taxPresets';
import { taxRegionFor, taxTitle } from '@/domain/tax/taxRegions';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { FormField } from '@/features/assets/form/components/FormField';
import { CURRENCY_OPTIONS, DEFAULT_CURRENCY } from '@/lib/money';

/**
 * Choose your home currency. Every item keeps the price and currency it was bought in; the app shows it in this
 * one at the current exchange rate, so switching back and forth never loses anything.
 */
export function CurrencySelector() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data } = useCurrency();
  const { data: ratesDate } = useRatesDate();
  const { data: rateOverrides } = useTaxRateOverrides();
  const current = data ?? DEFAULT_CURRENCY;
  const preset = taxPresetFor(current);
  const savedRate = formatTaxRate(resolvedTaxRate(current, rateOverrides ?? {}));
  const [rateDraft, setRateDraft] = useState<string | null>(null);
  const [rateError, setRateError] = useState<string | undefined>(undefined);
  const rateText = rateDraft ?? savedRate;

  const saveRate = (text: string) => {
    setRateDraft(text);
    const rate = parseTaxRate(text);
    if (rate === null) {
      setRateError('Enter a tax rate from 0 to 30, such as 10 or 8.25.');
      return;
    }
    setRateError(undefined);
    void setTaxRateOverride(db, current, rate).catch((error: unknown) => {
      Alert.alert('Could not save the rate', errorMessage(error));
    });
  };

  const choose = (code: string) => {
    if (code === current) return;
    haptics.select();
    setRateDraft(null);
    setRateError(undefined);
    changeCurrency(db, code).catch((error: unknown) => {
      Alert.alert('Could not change it', errorMessage(error));
    });
  };

  return (
    <View accessibilityRole="radiogroup">
      {CURRENCY_OPTIONS.map((option) => {
        const isSelected = option.code === current;
        return (
          <Pressable
            key={option.code}
            accessibilityRole="radio"
            accessibilityLabel={`${option.country}, ${option.code}`}
            accessibilityState={{ selected: isSelected }}
            onPress={() => choose(option.code)}
            style={[styles.row, { borderTopColor: colors.border }]}>
            <View style={[styles.radio, { borderColor: isSelected ? colors.accent : colors.textMuted }]}>
              {isSelected ? <View style={[styles.dot, { backgroundColor: colors.accent }]} /> : null}
            </View>
            <Text style={[styles.country, { color: colors.text }]}>{option.country}</Text>
            <Text style={[styles.code, { color: colors.textSecondary }]}>{option.code}</Text>
          </Pressable>
        );
      })}
      <Text style={[styles.note, { color: colors.textMuted }]}>
        Tax follows this country: {preset.label === 'Tax' ? taxTitle(taxRegionFor(current).name) : preset.label} for {taxRegionFor(current).country || current}. New items start with it, and you can change the country for any one item.
      </Text>
      <FormField
        label={`Default ${preset.label} rate (%)`}
        value={rateText}
        onChangeText={saveRate}
        error={rateError}
        keyboardType="decimal-pad"
      />
      <Text style={[styles.note, { color: colors.textMuted }]}>
        Prices are shown in this currency, converted from what each item was bought in. Each item keeps its original price.{' '}
        {ratesDate ? `Rates from ${new Date(ratesDate).toDateString()}.` : 'Rates are estimates until you are online.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Control.pad, minHeight: Control.height, borderTopWidth: StyleSheet.hairlineWidth },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  country: { flex: 1, fontSize: 15 },
  code: { fontSize: 13, fontWeight: '600', letterSpacing: 0.8 },
  note: { fontSize: 12, lineHeight: 17, paddingTop: Spacing.two },
});
