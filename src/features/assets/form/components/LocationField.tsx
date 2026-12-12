import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View, type TextInput } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';
import type { AccountType } from '@/features/account/accountType';

import { FormField } from './FormField';
import { ChoiceChips } from './ChoiceChips';
import { InfoButton } from './InfoButton';
import { locationInfo, placeLabel, placesFor } from '../locationPlaces';

/**
 * Where the item is kept, chosen from a short list. A personal account sees household places.
 * A business account sees workplace places. The info button explains the tax name for the currency
 * and that Regista does not decide a claim.
 */
export function LocationField({
  accountType,
  currency,
  value,
  onChange,
  error,
  inputRef,
  showInfo = true,
}: {
  accountType: AccountType;
  currency: string;
  value: string;
  onChange: (place: string) => void;
  error?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  /** The edit form already explains tax elsewhere, so it can hide this button. */
  showInfo?: boolean;
}) {
  const colors = useTheme();
  const options = placesFor(accountType).map((place) => ({ value: place, label: placeLabel(place) }));
  const selected = options.find((option) => option.value.toLowerCase() === value.trim().toLowerCase())?.value;

  return (
    <View style={styles.block}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Where is it kept?</Text>
        {showInfo ? <InfoButton info={locationInfo(accountType, currency)} label="About where it is kept" /> : null}
      </View>
      <ChoiceChips options={options} selected={selected} onSelect={onChange} />
      <FormField
        inputRef={inputRef}
        label="Other place"
        value={selected ? '' : value}
        onChangeText={onChange}
        placeholder="Attic, van 2, site shed"
        autoCapitalize="words"
      />
      {error ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  error: { fontSize: 13, lineHeight: 18 },
});
