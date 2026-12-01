import { ScrollView, StyleSheet, View } from 'react-native';

import { CategoryPill } from '@/features/assets/components/CategoryPill';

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
}

/** A row of single-select options, built on the same underlined label used by the filters. */
export function ChoiceChips<T extends string | number>({ options, selected, onSelect, scrollable = false }: ChoiceChipsProps<T>) {
  const chips = options.map((option) => (
    <CategoryPill
      key={option.value}
      label={option.label}
      isSelected={option.value === selected}
      onPress={() => onSelect(option.value)}
    />
  ));

  if (scrollable) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {chips}
      </ScrollView>
    );
  }
  return <View style={[styles.row, styles.wrap]}>{chips}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 18 },
  wrap: { flexWrap: 'wrap', columnGap: 18, rowGap: 4 },
});
