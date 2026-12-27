import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { RedRule } from '@/components/RedRule';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { SheetModal } from '@/components/SheetModal';
import { useRipple } from '@/components/useRipple';
import { Control, DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { decksFor, type AccountType } from '@/domain/account/accountType';
import { categoriesForMenu, deckOf, type CategoryDeck } from '@/domain/assets/categories';
import type { AssetCategory } from '@/types/asset';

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
  const ripple = useRipple();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? 'item' : 'items'}`}
      android_ripple={ripple}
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
  const { t } = useTranslation();
  const colors = useTheme();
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
    <SheetModal
      visible={visible}
      onClose={onClose}
      closeLabel="Close category list"
      maxHeight="82%"
      header={
        <>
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
        </>
      }>
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        <Row
          label={t('assets.all')}
          count={total}
          icon={{ ios: 'square.grid.2x2', android: 'grid_view' }}
          isSelected={value === 'all'}
          onPress={() => choose('all')}
        />
        <Row
          label={t('assets.sold')}
          count={soldCount}
          icon={{ ios: 'checkmark.seal', android: 'verified' }}
          isSelected={value === 'sold'}
          onPress={() => choose('sold')}
        />
        <View style={styles.pinGap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={[styles.pinRule, { backgroundColor: colors.border }]} />
        </View>
        {categoriesForMenu(deck).map((entry) => (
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
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: Control.height },
  heading: { fontFamily: DISPLAY_FONT, fontSize: 16, letterSpacing: 2, textTransform: 'uppercase' },
  reset: { flexDirection: 'row', alignItems: 'center', gap: Control.gap, borderWidth: 1, paddingHorizontal: Control.pad, height: Control.chip },
  resetLabel: { fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
  switch: { marginTop: Spacing.one },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.one },
  pinGap: { paddingTop: Spacing.two, paddingBottom: Spacing.one },
  pinRule: { height: 1, marginHorizontal: Spacing.two },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: Control.height,
    paddingHorizontal: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  marker: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3 },
  iconBox: { width: 36, height: 36, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  label: { flex: 1, fontSize: 16 },
  count: { fontFamily: DISPLAY_FONT, fontSize: 14, minWidth: 24, textAlign: 'right' },
});
