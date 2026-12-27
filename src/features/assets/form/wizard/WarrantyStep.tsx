import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch, Text, View } from 'react-native';

import { useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';

import { ChoiceChips } from '../components/ChoiceChips';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { MoreToggle } from '../components/MoreToggle';
import { WorkRecordFields } from '../components/WorkRecordFields';
import { warrantyAdvancedOpen } from '../fieldGates';
import { WARRANTY_OPTIONS } from '../formChoices';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

/**
 * Step six: when the warranty ends and one optional service reminder. The provider, extended cover and any
 * calibration/inspection cadence (Work items only) wait under more options.
 */
export function WarrantyStep({ form }: { form: AssetFormState }) {
  const { t } = useTranslation();
  const colors = useTheme();
  const { values, errors, setValue } = form;
  const [optionsOpen, setOptionsOpen] = useState(() => warrantyAdvancedOpen(values));
  const warrantyMonths = WARRANTY_OPTIONS.find(
    (option) => addMonthsIso(values.purchaseDate, option.value) === values.warrantyEndDate
  )?.value;
  return (
    <View style={styles.block}>
      <Text style={[styles.hint, { color: colors.textSecondary }]}>
        {t('wizard.warrantyHint')}
      </Text>
      <ChoiceChips
        options={WARRANTY_OPTIONS}
        selected={warrantyMonths}
        onSelect={(months) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, months))}
      />
      <DateField
        label={t('wizard.warrantyEnds')}
        value={values.warrantyEndDate}
        onChange={(date) => setValue('warrantyEndDate', date)}
        error={errors.warrantyEndDate}
      />
      <FormField
        label={t('wizard.serviceEvery')}
        value={values.maintenanceIntervalDays}
        onChangeText={(text) => setValue('maintenanceIntervalDays', text)}
        error={errors.maintenanceIntervalDays}
        keyboardType="number-pad"
      />
      <MoreToggle label={t('wizard.moreWarranty')} open={optionsOpen} onPress={() => setOptionsOpen((open) => !open)} />
      {optionsOpen ? (
        <>
          <FormField
            label={t('wizard.providerOptional')}
            value={values.warrantyProvider}
            onChangeText={(text) => setValue('warrantyProvider', text)}
          />
          <View style={styles.extended}>
            <View style={styles.extendedText}>
              <Text style={[styles.extendedTitle, { color: colors.textSecondary }]}>{t('wizard.extendedWarranty')}</Text>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {t('wizard.extendedWarrantyHint')}
              </Text>
            </View>
            <Switch
              accessibilityLabel={t('wizard.extendedWarranty')}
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
              label={t('wizard.extendedWarrantyDetails')}
              value={values.extendedWarrantyNote}
              onChangeText={(text) => setValue('extendedWarrantyNote', text)}
              multiline
            />
          ) : null}
          <WorkRecordFields
            part="schedule"
            recordClass={values.recordClass}
            rows={values.specs}
            onChange={(rows) => setValue('specs', rows)}
          />
        </>
      ) : null}
    </View>
  );
}
