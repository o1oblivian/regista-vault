import { useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { Disclosure } from '@/components/Disclosure';
import { useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';

import { ChoiceChips } from '../components/ChoiceChips';
import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { MoreToggle } from '../components/MoreToggle';
import { editFocusOpens } from '../editFocus';
import { WARRANTY_OPTIONS } from '../formChoices';
import { warrantySummary } from '../formSummaries';
import { FocusAnchor } from '../useEditFocus';
import { sectionStyles as styles, type SectionProps } from './sectionShared';

/** How long the warranty lasts; the provider and any extended cover wait under more options. */
export function WarrantySection({ form, focus, targeting }: SectionProps) {
  const colors = useTheme();
  const { values, errors, setValue } = form;
  const opened = editFocusOpens(focus);
  const [optionsOpen, setOptionsOpen] = useState(
    () => values.warrantyProvider.trim() !== '' || values.extendedWarranty
  );
  const warrantyMonths = WARRANTY_OPTIONS.find(
    (option) => addMonthsIso(values.purchaseDate, option.value) === values.warrantyEndDate
  )?.value;
  return (
    <Disclosure
      title="Warranty"
      summary={warrantySummary(values)}
      defaultOpen={opened.warranty}
      forceOpen={errors.warrantyEndDate !== undefined}>
      <ChoiceChips options={WARRANTY_OPTIONS} selected={warrantyMonths} onSelect={(m) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, m))} />
      <DateField label="Warranty ends" value={values.warrantyEndDate} onChange={(d) => setValue('warrantyEndDate', d)} error={errors.warrantyEndDate} />
      <MoreToggle label="More warranty options" open={optionsOpen} onPress={() => setOptionsOpen((open) => !open)} />
      {optionsOpen ? (
        <>
          <FocusAnchor name="warrantyProvider" active={focus === 'warrantyProvider'} handles={targeting}>
            <FormField
              inputRef={targeting.bindInput.warrantyProvider}
              label="Provider (optional)"
              value={values.warrantyProvider}
              onChangeText={(t) => setValue('warrantyProvider', t)}
              placeholder="Manufacturer, retailer or insurer"
            />
          </FocusAnchor>
          <View style={styles.extended}>
            <View style={styles.extendedText}>
              <Text style={[styles.extendedTitle, { color: colors.text }]}>Extended warranty</Text>
              <Text style={[styles.hint, { color: colors.textSecondary }]}>Only if you bought extra cover.</Text>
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
              onChangeText={(t) => setValue('extendedWarrantyNote', t)}
              placeholder="Provider and end date, as printed"
              multiline
            />
          ) : null}
        </>
      ) : null}
    </Disclosure>
  );
}
