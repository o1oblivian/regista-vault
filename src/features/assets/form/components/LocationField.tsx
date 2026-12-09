import type { ComponentRef, Ref } from 'react';
import { Alert, Pressable, StyleSheet, Text, View, type TextInput } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';
import type { AccountType } from '@/features/account/accountType';

import { FormField } from './FormField';
import { ChoiceChips } from './ChoiceChips';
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
}: {
  accountType: AccountType;
  currency: string;
  value: string;
  onChange: (place: string) => void;
  error?: string;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
}) {
  const colors = useTheme();
  const options = placesFor(accountType).map((place) => ({ value: place, label: placeLabel(place) }));
  const selected = options.find((option) => option.value.toLowerCase() === value.trim().toLowerCase())?.value;

  const showInfo = () => {
    const info = locationInfo(accountType, currency);
    Alert.alert(info.title, info.message);
  };

  return (
    <View style={styles.block}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Where is it kept?</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="About where it is kept"
          hitSlop={10}
          onPress={showInfo}
          style={[styles.info, { borderColor: colors.textSecondary }]}>
          <Text style={[styles.infoMark, { color: colors.textSecondary }]}>i</Text>
        </Pressable>
      </View>
      <ChoiceChips options={options} selected={selected} onSelect={onChange} />
      <FormField
        inputRef={inputRef}
        label="Somewhere else"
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
  info: { width: 16, height: 16, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  infoMark: { fontFamily: LABEL_FONT, fontSize: 10, lineHeight: 12 },
  error: { fontSize: 13, lineHeight: 18 },
});
