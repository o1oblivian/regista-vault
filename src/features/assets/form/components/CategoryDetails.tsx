import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';
import { CATEGORY_LABELS } from '@/domain/assets/categories';
import {
  categoryFieldsFor,
  isImeiKey,
  looksCellular,
  sameKey,
  specValue,
  withSpecValue,
  type CategoryField,
} from '@/features/assets/categoryFields';
import type { AssetCategory } from '@/types/asset';

import { newSpecRow, type SpecRow } from '../formValues';
import { FormField } from './FormField';

interface CategoryDetailsProps {
  category: AssetCategory | '';
  itemType: string;
  /** The item title. A phone name reveals the IMEI fields. */
  itemName?: string;
  /** Text read from a scan or a receipt. A phone label or an IMEI reveals the IMEI fields. */
  scanText?: string;
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
  /** Keys the work block already edits, so they are not asked twice. */
  omitKeys?: readonly string[];
}

/**
 * The fields that belong to this kind of item: an IMEI for a phone, a size and colour for shoes, a frame number for
 * a bike. They are spec rows underneath, so a scan fills them and they are saved like any other spec. A value that
 * looks wrong gets a plain note, never a block: the person decides.
 *
 * IMEI and IMEI 2 stay hidden until the item is a phone or cellular device, a scan already found one, or the owner
 * asks for them. Leaving them blank never blocks the next step.
 */
export function CategoryDetails({
  category,
  itemType,
  itemName = '',
  scanText = '',
  rows,
  onChange,
  omitKeys = [],
}: CategoryDetailsProps) {
  const colors = useTheme();
  const [imeiOpen, setImeiOpen] = useState(false);
  const allFields = categoryFieldsFor(category, itemType, [itemName, scanText]).filter((field) => !omitKeys.some((key) => sameKey(field.key, key)));
  const imeiFilled = allFields.some((field) => isImeiKey(field.key) && specValue(rows, field.key).trim() !== '');
  const showImei = imeiOpen || imeiFilled || looksCellular(itemType, itemName, scanText);
  const fields = showImei ? allFields : allFields.filter((field) => !isImeiKey(field.key));
  const offerImei = allFields.some((field) => isImeiKey(field.key)) && !showImei;
  if (category === '' || (fields.length === 0 && !offerImei)) return null;

  const set = (field: CategoryField, typed: string) => {
    // Tidy as the person types only where it cannot fight them: digits for numbers. The rest is tidied on leaving.
    const next = field.numeric ? typed.replace(/[^\d\s-]/g, '') : typed;
    onChange(withSpecValue(rows, field.key, next, newSpecRow));
  };

  const tidy = (field: CategoryField) => {
    const typed = specValue(rows, field.key);
    const cleaned = field.normalize ? field.normalize(typed) : typed.trim();
    if (cleaned !== typed) onChange(withSpecValue(rows, field.key, cleaned, newSpecRow));
  };

  return (
    <View style={styles.block}>
      <Text style={[styles.title, { color: colors.textSecondary }]}>{CATEGORY_LABELS[category]} details</Text>
      {fields.map((field) => {
        const value = specValue(rows, field.key);
        const note = field.hint?.(value);
        return (
          <View key={field.key} style={styles.field}>
            <FormField
              label={field.label}
              value={value}
              onChangeText={(text) => set(field, text)}
              onBlur={() => tidy(field)}
              placeholder={field.placeholder}
              autoCapitalize={field.capitals ? 'characters' : 'sentences'}
              autoCorrect={false}
              keyboardType={field.numeric ? 'number-pad' : 'default'}
              wrap
            />
            {note ? <Text style={[styles.note, { color: colors.tones.warning.foreground }]}>{note}</Text> : null}
          </View>
        );
      })}
      {offerImei ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Add IMEI / Dual SIM" onPress={() => setImeiOpen(true)}>
          <Text style={[styles.add, { color: colors.accent }]}>+ Add IMEI / Dual SIM</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  title: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  field: { gap: 4 },
  note: { fontSize: 12 },
  add: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
