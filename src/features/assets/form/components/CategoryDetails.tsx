import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';
import { CATEGORY_LABELS } from '@/domain/assets/categories';
import { categoryFieldsFor, sameKey, specValue, withSpecValue, type CategoryField } from '@/features/assets/categoryFields';
import type { AssetCategory } from '@/types/asset';

import { newSpecRow, type SpecRow } from '../formValues';
import { FormField } from './FormField';

interface CategoryDetailsProps {
  category: AssetCategory | '';
  itemType: string;
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
  /** Keys the work block already edits, so they are not asked twice. */
  omitKeys?: readonly string[];
}

/**
 * The fields that belong to this kind of item: an IMEI for a phone, a size and colour for shoes, a frame number for
 * a bike. They are spec rows underneath, so a scan fills them and they are saved like any other spec. A value that
 * looks wrong gets a plain note, never a block: the person decides.
 */
export function CategoryDetails({ category, itemType, rows, onChange, omitKeys = [] }: CategoryDetailsProps) {
  const colors = useTheme();
  const fields = categoryFieldsFor(category, itemType).filter((field) => !omitKeys.some((key) => sameKey(field.key, key)));
  if (category === '' || fields.length === 0) return null;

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
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 14 },
  title: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  field: { gap: 4 },
  note: { fontSize: 12 },
});
