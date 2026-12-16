import { ScrollView, StyleSheet, View } from 'react-native';

import { Control, Spacing } from '@/core/theme';
import { CategoryPill } from '@/features/assets/components/CategoryPill';

/** Four or fewer sit side by side at one width. More stay on one line and scroll, unless the caller asks them to wrap. */
const SIDE_BY_SIDE = 4;

export interface ChoiceOption<T extends string | number> {
  value: T;
  label: string;
}

interface ChoiceChipsProps<T extends string | number> {
  options: readonly ChoiceOption<T>[];
  selected: T | undefined;
  onSelect: (value: T) => void;
  /** One swipeable line instead of wrapping, for long lists such as the user's own items. */
  scrollable?: boolean;
  /** Several rows of equal cells. Used for categories, filing and where the item is kept. */
  wrap?: boolean;
  /** How many equal cells share a row. Two for longer labels, three for short category names. */
  columns?: 2 | 3;
}

/** A row of single-select options, built on the same underlined label used by the filters. */
export function ChoiceChips<T extends string | number>({
  options,
  selected,
  onSelect,
  scrollable = false,
  wrap = false,
  columns = 2,
}: ChoiceChipsProps<T>) {
  const equal = !wrap && !scrollable && options.length > 0 && options.length <= SIDE_BY_SIDE;
  const chips = options.map((option) => (
    <CategoryPill
      key={option.value}
      label={option.label}
      isSelected={option.value === selected}
      onPress={() => onSelect(option.value)}
      fill={equal}
    />
  ));

  if (wrap) {
    return (
      <View style={styles.wrap}>
        {options.map((option) => (
          <View key={option.value} style={[styles.cell, { width: `${100 / columns}%` }]}>
            <CategoryPill
              label={option.label}
              isSelected={option.value === selected}
              onPress={() => onSelect(option.value)}
              tile
            />
          </View>
        ))}
      </View>
    );
  }
  if (equal) return <View style={styles.row}>{chips}</View>;

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {chips}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', margin: -Spacing.one },
  cell: { padding: Spacing.one },
});
