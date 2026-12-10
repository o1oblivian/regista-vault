import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RedRule } from '@/components/RedRule';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { decksFor, type AccountType } from '@/features/account/accountType';
import type { AssetCategory } from '@/types/asset';

import { categoriesInDeck, deckOf, type CategoryDeck } from '../categories';
import type { CategoryChoice } from '../logic/categoryCounts';

interface CategorySheetProps {
  visible: boolean;
  onClose: () => void;
  value: CategoryChoice;
  onSelect: (choice: CategoryChoice) => void;
  counts: Record<AssetCategory, number>;
  total: number;
  soldCount: number;
  /** The plan's ledger. One deck. An item already filed on the other deck is not offered here. */
  accountType: AccountType;
}

interface RowProps {
  label: string;
  count: number;
  icon: SymbolViewProps['name'];
  isSelected: boolean;
  onPress: () => void;
}

function Row({ label, count, icon, isSelected, onPress }: RowProps) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'item' : 'items'}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border, backgroundColor: pressed || isSelected ? colors.backgroundSelected : 'transparent' },
      ]}>
      {isSelected ? <View style={[styles.marker, { backgroundColor: colors.accent }]} /> : null}
      <View style={[styles.iconBox, { borderColor: colors.border }]}>
        <SymbolView name={icon} tintColor={colors.text} size={20} />
      </View>
      <Text
        numberOfLines={1}
        style={[styles.label, { color: count === 0 && !isSelected ? colors.textMuted : colors.text }]}>
        {label}
      </Text>
      <Text style={[styles.count, { color: colors.textSecondary }]}>{count}</Text>
    </Pressable>
  );
}

/** "Select category": All categories and Sold first, then the ledger's own categories as rows. Picking one closes the sheet. */
export function CategorySheet({ visible, onClose, value, onSelect, counts, total, soldCount, accountType }: CategorySheetProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const decks = decksFor(accountType);
  const [deckChoice, setDeckChoice] = useState<CategoryDeck | null>(null);
  // The owner's pick if it still applies, else the deck of the active filter, else the account's first deck.
  const activeDeck = value === 'all' || value === 'sold' ? undefined : deckOf(value);
  const deck: CategoryDeck =
    deckChoice && decks.includes(deckChoice) ? deckChoice : activeDeck && decks.includes(activeDeck) ? activeDeck : decks[0];
  const choose = (choice: CategoryChoice) => {
    onSelect(choice);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable accessibilityLabel="Close category list" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.backgroundSheet, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
          <View style={[styles.handle, { backgroundColor: colors.sheetHandle }]} />
          <View style={styles.top}>
            <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
              Select category
            </Text>
            {value !== 'all' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset to all categories"
                hitSlop={8}
                onPress={() => choose('all')}
                style={[styles.reset, { borderColor: colors.text }]}>
                <SymbolView name={{ ios: 'arrow.counterclockwise', android: 'refresh' }} tintColor={colors.text} size={12} />
                <Text style={[styles.resetLabel, { color: colors.text }]}>Reset to All</Text>
              </Pressable>
            ) : null}
          </View>
          <RedRule style={styles.rule} />
          {decks.length > 1 ? (
            <View style={styles.switch}>
              <SegmentedTabs
                options={[
                  { id: 'personal', label: 'Personal' },
                  { id: 'business', label: 'Business' },
                ]}
                value={deck}
                onChange={setDeckChoice}
              />
            </View>
          ) : null}
          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <Row
              label="All categories"
              count={total}
              icon={{ ios: 'square.grid.2x2', android: 'grid_view' }}
              isSelected={value === 'all'}
              onPress={() => choose('all')}
            />
            <Row
              label="Sold"
              count={soldCount}
              icon={{ ios: 'checkmark.seal', android: 'verified' }}
              isSelected={value === 'sold'}
              onPress={() => choose('sold')}
            />
            {categoriesInDeck(deck).map((entry) => (
              <Row
                key={entry.id}
                label={entry.label}
                count={counts[entry.id]}
                icon={entry.icon}
                isSelected={value === entry.id}
                onPress={() => choose(entry.id)}
              />
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '82%', paddingHorizontal: Spacing.three },
  handle: { alignSelf: 'center', width: 36, height: 3, marginTop: Spacing.two, marginBottom: Spacing.two },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
  heading: { fontFamily: DISPLAY_FONT, fontSize: 16, letterSpacing: 2, textTransform: 'uppercase' },
  reset: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, paddingHorizontal: 10, height: 28 },
  resetLabel: { fontFamily: DISPLAY_FONT, fontSize: 10, letterSpacing: 1.5, textTransform: 'uppercase' },
  switch: { marginTop: Spacing.one },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.one },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 56,
    paddingHorizontal: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  marker: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3 },
  iconBox: { width: 36, height: 36, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontSize: 16 },
  count: { fontFamily: DISPLAY_FONT, fontSize: 14, minWidth: 24, textAlign: 'right' },
});
