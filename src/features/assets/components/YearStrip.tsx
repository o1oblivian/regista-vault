import { ScrollView, StyleSheet } from 'react-native';

import { Control } from '@/core/theme';

import type { CostBasisYear } from '../logic/costBasisView';
import { CategoryPill } from './CategoryPill';

/**
 * All, then each purchase year, newest first. Choosing one retargets the total, the categories and the holdings.
 */
export function YearStrip({
  years,
  selected,
  onSelect,
}: {
  years: readonly string[];
  selected: CostBasisYear;
  onSelect: (year: CostBasisYear) => void;
}) {
  if (years.length === 0) return null;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      <CategoryPill label="All" isSelected={selected === 'all'} onPress={() => onSelect('all')} />
      {years.map((year) => (
        <CategoryPill key={year} label={year} isSelected={selected === year} onPress={() => onSelect(year)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap, paddingTop: Control.gap },
});
