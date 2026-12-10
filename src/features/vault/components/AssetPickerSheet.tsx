import { SymbolView } from 'expo-symbols';
import { memo, useCallback, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AssetPhoto } from '@/components/AssetPhoto';
import { RedRule } from '@/components/RedRule';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { CATEGORY_ICONS, CATEGORY_SHORT_LABELS } from '@/features/assets/categories';
import { CategoryPill } from '@/features/assets/components/CategoryPill';
import { formatShortDate } from '@/lib/dates';
import type { Asset } from '@/types/asset';

import { assetSubtitle, categoriesInUse, filterAssets, type CategoryFilter } from '../assetPicker';

interface AssetPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  assets: readonly Asset[];
  /** The linked item's id, or `null` when the document belongs to nothing. */
  selectedId: string | null;
  /** Called with an item's id, or `null` for no item. The sheet closes itself afterwards. */
  onSelect: (assetId: string | null) => void;
}

interface RowProps {
  asset: Asset;
  isSelected: boolean;
  onPress: (asset: Asset) => void;
}

const Row = memo(function Row({ asset, isSelected, onPress }: RowProps) {
  const colors = useTheme();
  const subtitle = assetSubtitle(asset);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${asset.name}, ${subtitle}`}
      onPress={() => onPress(asset)}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border, backgroundColor: pressed || isSelected ? colors.backgroundSelected : 'transparent' },
      ]}>
      {isSelected ? <View style={[styles.marker, { backgroundColor: colors.accent }]} /> : null}
      <AssetPhoto uri={asset.photoUrl} icon={CATEGORY_ICONS[asset.category]} iconSize={18} style={styles.thumb} />
      <View style={styles.rowText}>
        <Text numberOfLines={2} style={[styles.rowTitle, { color: colors.text }]}>
          {asset.name}
        </Text>
        <Text numberOfLines={1} style={[styles.rowSubtitle, { color: colors.textSecondary }]}>
          {subtitle}
        </Text>
      </View>
      <Text style={[styles.rowDate, { color: colors.textMuted }]}>{formatShortDate(asset.purchaseDate)}</Text>
    </Pressable>
  );
});

/**
 * Full-height picker for the item a document belongs to, built for a long list: the search box is focused as soon as it
 * opens and narrows the list as you type, category pills cut it down further, and tapping a row links it and closes.
 */
export function AssetPickerSheet({ visible, onClose, assets, selectedId, onSelect }: AssetPickerSheetProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [wasVisible, setWasVisible] = useState(visible);

  // Each opening starts with a clean search.
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setQuery('');
      setCategory('all');
    }
  }

  const categories = useMemo(() => categoriesInUse(assets), [assets]);
  const results = useMemo(() => filterAssets(assets, query, category), [assets, query, category]);
  const isFiltering = query.trim() !== '' || category !== 'all';

  const choose = useCallback(
    (assetId: string | null) => {
      onSelect(assetId);
      onClose();
    },
    [onClose, onSelect],
  );
  const pickAsset = useCallback((asset: Asset) => choose(asset.id), [choose]);

  const renderItem: ListRenderItem<Asset> = useCallback(
    ({ item }) => <Row asset={item} isSelected={item.id === selectedId} onPress={pickAsset} />,
    [pickAsset, selectedId],
  );

  const noneRow = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: selectedId === null }}
      onPress={() => choose(null)}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border, backgroundColor: pressed || selectedId === null ? colors.backgroundSelected : 'transparent' },
      ]}>
      {selectedId === null ? <View style={[styles.marker, { backgroundColor: colors.accent }]} /> : null}
      <View style={[styles.thumb, styles.noneThumb, { borderColor: colors.border }]}>
        <SymbolView name={{ ios: 'minus', android: 'remove' }} tintColor={colors.textMuted} size={18} />
      </View>
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>None</Text>
        <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]}>Not linked to an item</Text>
      </View>
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => inputRef.current?.focus()}
      statusBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable accessibilityLabel="Close item list" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.backgroundSheet, paddingTop: Math.max(insets.top, Spacing.three), paddingBottom: Math.max(insets.bottom, Spacing.two) },
          ]}>
          <View style={[styles.handle, { backgroundColor: colors.sheetHandle }]} />
          <View style={styles.top}>
            <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
              Belongs to
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={styles.close}>
              <Text style={[styles.closeLabel, { color: colors.text }]}>Close</Text>
            </Pressable>
          </View>
          <RedRule style={styles.rule} />

          <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
            <SymbolView name={{ ios: 'magnifyingglass', android: 'search' }} tintColor={colors.textMuted} size={16} />
            <TextInput
              ref={inputRef}
              value={query}
              onChangeText={setQuery}
              autoFocus
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              placeholder="Search name, brand, model, serial or room"
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.accent}
              accessibilityLabel="Search items"
              style={[styles.input, { color: colors.text }]}
            />
            {query !== '' ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => setQuery('')}>
                <SymbolView name={{ ios: 'xmark.circle.fill', android: 'cancel' }} tintColor={colors.textMuted} size={18} />
              </Pressable>
            ) : null}
          </View>

          {categories.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.pillScroll}
              contentContainerStyle={styles.pills}>
              <CategoryPill label="All" isSelected={category === 'all'} onPress={() => setCategory('all')} />
              {categories.map((id) => (
                <CategoryPill key={id} label={CATEGORY_SHORT_LABELS[id]} isSelected={category === id} onPress={() => setCategory(id)} />
              ))}
            </ScrollView>
          ) : null}

          <Text style={[styles.count, { color: colors.textMuted }]} accessibilityLiveRegion="polite">
            {isFiltering ? `${results.length} of ${assets.length} items` : `${assets.length} ${assets.length === 1 ? 'item' : 'items'}`}
          </Text>

          <FlatList
            data={results}
            keyExtractor={(asset) => asset.id}
            renderItem={renderItem}
            ListHeaderComponent={isFiltering ? undefined : noneRow}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>No matching items</Text>
                <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                  Try a different word, a shorter serial number, or switch the category to All.
                </Text>
              </View>
            }
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
            initialNumToRender={14}
            windowSize={9}
            style={styles.list}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '94%', paddingHorizontal: Spacing.three },
  handle: { alignSelf: 'center', width: 36, height: 3, marginBottom: Spacing.two },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
  heading: { fontFamily: DISPLAY_FONT, fontSize: 16, letterSpacing: 2, textTransform: 'uppercase' },
  close: { minHeight: 40, justifyContent: 'center' },
  closeLabel: { fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase' },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.three },
  search: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.three, minHeight: 48 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  pillScroll: { flexGrow: 0, marginTop: Spacing.one },
  pills: { gap: Spacing.three, paddingRight: Spacing.three, alignItems: 'center' },
  count: { fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', marginTop: Spacing.two, marginBottom: Spacing.one },
  list: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 68,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  marker: { position: 'absolute', left: 0, top: 12, bottom: 12, width: 3 },
  thumb: { width: 48, height: 48 },
  noneThumb: { borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, lineHeight: 20 },
  rowSubtitle: { fontSize: 13 },
  rowDate: { fontFamily: DISPLAY_FONT, fontSize: 11, letterSpacing: 0.5, alignSelf: 'flex-start', marginTop: 2 },
  empty: { paddingVertical: Spacing.five, paddingHorizontal: Spacing.three, gap: Spacing.one, alignItems: 'center' },
  emptyTitle: { fontFamily: DISPLAY_FONT, fontSize: 14, letterSpacing: 1.5, textTransform: 'uppercase' },
  emptyBody: { fontSize: 14, textAlign: 'center' },
});
