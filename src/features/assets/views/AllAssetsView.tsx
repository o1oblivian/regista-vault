import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { ViewMode } from '@/components/ListToolbar';
import { ThemedText } from '@/components/themed-text';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { useAccountType, useMaintenanceItems } from '@/db/hooks';
import { DEFAULT_ACCOUNT_TYPE } from '@/features/account/accountType';
import { todayIso } from '@/lib/dates';
import type { Asset, MaintenanceItem, VaultDocument } from '@/types/asset';

import { CATEGORY_LABELS } from '../categories';
import { AssetCard } from '../components/AssetCard';
import { AssetsEmptyState } from '../components/AssetsEmptyState';
import { AssetTile } from '../components/AssetTile';
import { CollectionToolbar } from '../components/CollectionToolbar';
import { CategorySheet } from '../components/CategorySheet';
import { NextMovesCarousel } from '../components/NextMovesCarousel';
import { PortfolioStatsHeader } from '../components/PortfolioStatsHeader';
import { computePortfolioStats, filterAssets } from '../logic/assetSelectors';
import { countByCategory, type CategoryChoice } from '../logic/categoryCounts';
import { selectNextMoves } from '../logic/nextBestMove';

const NO_MAINTENANCE: MaintenanceItem[] = [];
const TILE_GAP = 12;

function openAsset(asset: Asset) {
  router.push({ pathname: '/asset/[id]', params: { id: asset.id } });
}

interface AllAssetsViewProps {
  assets: readonly Asset[];
  documents: readonly VaultDocument[];
  error: Error | null;
}

/**
 * The master register: the whole portfolio at a glance, one next step, then a searchable list filtered by
 * product category. Everything that adds or exports lives elsewhere (the + button, the Work tab, an item).
 */
export function AllAssetsView({ assets, documents, error }: AllAssetsViewProps) {
  const [category, setCategory] = useState<CategoryChoice>('all');
  const [query, setQuery] = useState('');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const colors = useTheme();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const { width: windowWidth } = useWindowDimensions();
  const { data: maintenanceItems } = useMaintenanceItems();
  const { data: accountType } = useAccountType();

  const stats = computePortfolioStats(assets);
  const counts = countByCategory(assets);
  // Any of the sixteen can be picked, even an empty one: the list then says so and the badge resets it.
  const activeCategory = category;
  const isFiltering = activeCategory !== 'all';
  const visibleAssets = filterAssets(assets, activeCategory, query);
  const nextMoves = selectNextMoves({
    assets: [...assets],
    maintenance: maintenanceItems ?? NO_MAINTENANCE,
    documents: [...documents],
    today: todayIso(),
  });

  const isTiles = viewMode === 'tiles';
  const tileWidth = (windowWidth - Spacing.three * 2 - TILE_GAP) / 2;
  const countLabel = `${visibleAssets.length} ${visibleAssets.length === 1 ? 'item' : 'items'}`;

  const renderItem = useCallback(
    ({ item }: { item: Asset }) =>
      isTiles ? (
        <AssetTile asset={item} width={tileWidth} onPress={openAsset} />
      ) : (
        <View style={styles.cardWrapper}>
          <AssetCard asset={item} onPress={openAsset} />
        </View>
      ),
    [isTiles, tileWidth],
  );

  const header = (
    <View style={styles.header}>
      <PortfolioStatsHeader stats={stats} />
      <NextMovesCarousel moves={nextMoves} />
      <CollectionToolbar
        countLabel={isFiltering ? ` · ${countLabel}` : countLabel}
        query={query}
        onChangeQuery={setQuery}
        isFiltering={isFiltering}
        onOpenMenu={() => setIsSheetOpen(true)}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
      />
      {isFiltering ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset to all categories"
          onPress={() => setCategory('all')}
          style={[styles.badge, { borderColor: colors.text }]}
        >
          <Text style={[styles.badgeLabel, { color: colors.text }]}>Reset to All</Text>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.text} size={11} />
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <>
      <FlatList
        // The column count cannot change on a live list, so each view mode gets its own.
        key={viewMode}
        numColumns={isTiles ? 2 : 1}
        columnWrapperStyle={isTiles ? styles.tileRow : undefined}
        data={visibleAssets}
        keyExtractor={(asset) => asset.id}
        renderItem={renderItem}
        ListHeaderComponent={header}
        ListEmptyComponent={
          error ? (
            <ThemedText themeColor="danger" style={styles.title}>
              Could not load assets: {error.message}
            </ThemedText>
          ) : (
            <AssetsEmptyState
              filterLabel={activeCategory === 'all' ? null : CATEGORY_LABELS[activeCategory]}
              query={query}
            />
          )
        }
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      />
      <CategorySheet
        visible={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        value={activeCategory}
        onSelect={setCategory}
        counts={counts}
        total={assets.length}
      accountType={accountType ?? DEFAULT_ACCOUNT_TYPE}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.four - 4, paddingBottom: Spacing.two },
  title: { paddingHorizontal: Spacing.three },
  listContent: { paddingBottom: Spacing.six + Spacing.four },
  cardWrapper: { paddingHorizontal: Spacing.three, paddingBottom: 14 },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: Spacing.three,
    paddingHorizontal: 12,
    height: 30,
    borderWidth: 1,
  },
  badgeLabel: {
    fontFamily: DISPLAY_FONT,
    fontSize: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  tileRow: {
    paddingHorizontal: Spacing.three,
    gap: TILE_GAP,
    paddingBottom: Spacing.three,
  },
});
