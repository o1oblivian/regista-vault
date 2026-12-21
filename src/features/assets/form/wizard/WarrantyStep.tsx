import { Switch, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';

import { ChoiceChips } from '../components/ChoiceChips';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { WARRANTY_OPTIONS } from '../formChoices';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

/** Step six: who gives the warranty, how long it lasts, and any extended cover. */
export function WarrantyStep({ form }: { form: AssetFormState }) {
  const colors = useTheme();
  const { values, errors, setValue } = form;
  const warrantyMonths = WARRANTY_OPTIONS.find(
    (option) => addMonthsIso(values.purchaseDate, option.value) === values.warrantyEndDate
  )?.value;
  return (
    <View style={styles.block}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        The end date starts one year after the purchase date, unless the code named a different term. Match it to the card.
      </Text>
      <FormField
        label="Provider (optional)"
        value={values.warrantyProvider}
        onChangeText={(text) => setValue('warrantyProvider', text)}
      />
      <ChoiceChips
        options={WARRANTY_OPTIONS}
        selected={warrantyMonths}
        onSelect={(months) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, months))}
      />
      <DateField
        label="Warranty ends"
        value={values.warrantyEndDate}
        onChange={(date) => setValue('warrantyEndDate', date)}
        error={errors.warrantyEndDate}
      />
      <View style={styles.extended}>
        <View style={styles.extendedText}>
          <Text style={[styles.extendedTitle, { color: colors.textSecondary }]}>Extended warranty</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            Turn this on only if you bought extra cover. Regista does not look one up.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Extended warranty"
          value={values.extendedWarranty}
          onValueChange={(on) => {
            setValue('extendedWarranty', on);
            if (!on) setValue('extendedWarrantyNote', '');
          }}
          trackColor={{ true: colors.accent }}
        />
      </View>
      {values.extendedWarranty ? (
        <FormField
          label="Extended warranty details"
          value={values.extendedWarrantyNote}
          onChangeText={(text) => setValue('extendedWarrantyNote', text)}
          multiline
        />
      ) : null}
    </View>
  );
}
