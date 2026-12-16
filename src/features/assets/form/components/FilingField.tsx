import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';
import type { RecordClass } from '@/types/asset';

import { filedAsInfo } from '../fieldInfo';
import { ChoiceChips, type ChoiceOption } from './ChoiceChips';
import { InfoButton } from './InfoButton';

/**
 * How the owner files the record: one of Personal, Work / Business, School / Kids or Collectible / Luxury. There is
 * no "Not set": a record is always filed somewhere, so nothing is selected until the owner chooses.
 */
export function FilingField({
  options,
  selected,
  onSelect,
  error,
  regionCode,
}: {
  options: readonly ChoiceOption<RecordClass>[];
  selected: RecordClass | undefined;
  onSelect: (value: RecordClass) => void;
  error?: string;
  /** Currency, or the tax country chosen for this item. The info text follows it. */
  regionCode: string;
}) {
  const colors = useTheme();
  return (
    <View style={styles.block}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>File this record as</Text>
        <InfoButton info={filedAsInfo(regionCode)} label="About filing this record" />
      </View>
      <ChoiceChips options={options} selected={selected} onSelect={onSelect} wrap columns={2} />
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
