import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { CATEGORY_ICONS } from '@/domain/assets/categories';
import type { CategorySuggestion } from '@/features/assets/categorySuggestions';
import { haptics } from '@/lib/haptics';
import type { AssetCategory } from '@/types/asset';

import { ChoiceChips, type ChoiceOption } from './ChoiceChips';

interface CategoryPickerProps {
  /** Every category this plan can file under, with its short label. */
  options: readonly ChoiceOption<AssetCategory>[];
  selected: AssetCategory | undefined;
  onSelect: (category: AssetCategory) => void;
  /** The likely categories, best first, each with the reason. Empty when nothing in the item points at one. */
  suggestions: readonly CategorySuggestion[];
}

/**
 * The category step. What the item looks like (its name, a scan, a label, how the owner filed the same brand before)
 * is offered first as a short list with the reason beside each, and every other category stays one tap away below.
 */
export function CategoryPicker({ options, selected, onSelect, suggestions }: CategoryPickerProps) {
  const colors = useTheme();
  const labels = new Map(options.map((option) => [option.value, option.label]));
  const shown = suggestions.filter((suggestion) => labels.has(suggestion.category));

  return (
    <View style={styles.block}>
      {shown.length > 0 ? (
        <View style={styles.block}>
          <Text style={[styles.kicker, { color: colors.textSecondary }]}>Suggested</Text>
          <View style={styles.list}>
            {shown.map((suggestion) => {
              const chosen = suggestion.category === selected;
              const label = labels.get(suggestion.category) ?? '';
              return (
                <Pressable
                  key={suggestion.category}
                  accessibilityRole="button"
                  accessibilityLabel={`${label}. ${suggestion.reason}`}
                  accessibilityState={{ selected: chosen }}
                  onPress={() => {
                    haptics.select();
                    onSelect(suggestion.category);
                  }}
                  style={({ pressed }) => [
                    styles.row,
                    { borderColor: chosen ? colors.accent : colors.border, opacity: pressed ? 0.6 : 1 },
                  ]}>
                  <View style={[styles.icon, { backgroundColor: colors.backgroundSelected }]}>
                    <SymbolView name={CATEGORY_ICONS[suggestion.category]} tintColor={chosen ? colors.accent : colors.text} size={18} />
                  </View>
                  <View style={styles.text}>
                    <Text style={[styles.title, { color: chosen ? colors.accent : colors.text }]}>{label}</Text>
                    <Text style={[styles.reason, { color: colors.textMuted }]} textBreakStrategy="simple">
                      {suggestion.best && !chosen ? `Best match. ${suggestion.reason}` : suggestion.reason}
                    </Text>
                  </View>
                  <SymbolView
                    name={chosen ? 'checkmark.circle.fill' : 'circle'}
                    tintColor={chosen ? colors.accent : colors.textMuted}
                    size={20}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      <View style={styles.block}>
        {shown.length > 0 ? <Text style={[styles.kicker, { color: colors.textSecondary }]}>All categories</Text> : null}
        <ChoiceChips options={options} selected={selected} onSelect={onSelect} wrap columns={3} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  list: { gap: Spacing.two },
  kicker: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
  },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
  title: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase' },
  reason: { fontSize: 12, lineHeight: 16, textDecorationLine: 'none', includeFontPadding: false },
});
