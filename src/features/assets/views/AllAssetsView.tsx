import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import type { ViewMode } from '@/components/ListToolbar';
import { ThemedText } from '@/components/themed-text';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { useLedger, useMaintenanceItems } from '@/db/hooks';
import { scanDeps } from '@/features/catalog/online/scanDeps';
import type { ScanRouteKind } from '@/features/catalog/online/scannedCode';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { routeScannedCode } from '@/features/intake/routeScan';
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
import { LIST_ROW_HEIGHT, mapCollectionScroll, tilePairs, tileRowHeight, type TilePair } from '../logic/collectionScroll';
import { selectNextMoves } from '../logic/nextBestMove';

const NO_MAINTENANCE: MaintenanceItem[] = [];
const TILE_GAP = 8;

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
  const db = useSQLiteContext();
  const [category, setCategory] = useState<CategoryChoice>('all');
  const [query, setQuery] = useState('');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const scanGeneration = useRef(0);
  const colors = useTheme();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const { width: windowWidth } = useWindowDimensions();
  const { data: maintenanceItems } = useMaintenanceItems();
  const accountType = useLedger();

  const ownedCount = assets.filter((asset) => asset.listingStatus !== 'sold').length;
  const counts = countByCategory(assets);
  // Any of the sixteen can be picked, even an empty one: the list then says so and the badge resets it.
  const activeCategory = category;
  const isFiltering = activeCategory !== 'all';
  const categoryAssets = useMemo(
    () => filterAssets(assets, activeCategory, ''),
    [assets, activeCategory]
  );
  const visibleAssets = useMemo(
    () => filterAssets(assets, activeCategory, query),
    [assets, activeCategory, query]
  );
  // Cost basis follows the owned items in the category on screen. The Sold archive does not change that figure.
  const stats = useMemo(
    () => computePortfolioStats(activeCategory === 'sold' ? assets.filter((asset) => asset.listingStatus !== 'sold') : categoryAssets),
    [activeCategory, assets, categoryAssets],
  );
  const today = todayIso();
  const nextMoves = useMemo(
    () =>
      selectNextMoves({
        assets: [...assets],
        maintenance: maintenanceItems ?? NO_MAINTENANCE,
        documents: [...documents],
        today,
      }),
    [assets, maintenanceItems, documents, today]
  );

  const isTiles = viewMode === 'tiles';
  const tileWidth = (windowWidth - Spacing.three * 2 - TILE_GAP) / 2;
  const countLabel =
    activeCategory === 'sold'
      ? `${visibleAssets.length} sold`
      : `${visibleAssets.length} ${visibleAssets.length === 1 ? 'item' : 'items'}`;
  const pairs = useMemo(() => (isTiles ? tilePairs(visibleAssets) : []), [isTiles, visibleAssets]);
  const listRef = useRef<FlatList<Asset | TilePair>>(null);
  const offsetRef = useRef(0);
  const headerHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const rowHeightRef = useRef({ list: LIST_ROW_HEIGHT, tiles: 0 });
  const restoreOffset = useRef<number | null>(null);

  const onHeaderLayout = useCallback((height: number) => {
    if (height > 0) headerHeightRef.current = height;
  }, []);

  const onChangeViewMode = useCallback((mode: ViewMode) => {
    if (mode === viewMode) return;
    const measuredTiles = rowHeightRef.current.tiles;
    restoreOffset.current = mapCollectionScroll({
      offset: offsetRef.current,
      headerHeight: headerHeightRef.current,
      from: viewMode,
      to: mode,
      listRowHeight: rowHeightRef.current.list,
      tileRowHeight: measuredTiles > 0 ? measuredTiles : tileRowHeight(tileWidth),
    });
    setViewMode(mode);
  }, [tileWidth, viewMode]);

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetRef.current = event.nativeEvent.contentOffset.y;
  }, []);

  const onContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeightRef.current = height;
    const offset = restoreOffset.current;
    if (offset == null || height < offset) return;
    listRef.current?.scrollToOffset({ offset, animated: false });
    restoreOffset.current = null;
  }, []);

  useLayoutEffect(() => {
    if (restoreOffset.current == null) return;
    let frame = 0;
    let attempts = 0;
    const apply = () => {
      const offset = restoreOffset.current;
      if (offset == null) return;
      const height = contentHeightRef.current;
      if (height === 0 || offset <= height) listRef.current?.scrollToOffset({ offset, animated: false });
      if (height >= offset && height > 0) {
        restoreOffset.current = null;
        return;
      }
      attempts += 1;
      if (attempts < 8) frame = requestAnimationFrame(apply);
    };
    apply();
    return () => cancelAnimationFrame(frame);
  }, [viewMode]);

  const rememberRow = useCallback((mode: ViewMode, height: number) => {
    if (height <= 0) return;
    const known = rowHeightRef.current[mode];
    // Keep the first measured row. Later rows can be a line taller and would skew the mapping.
    if (mode === 'tiles' ? known === 0 : known === LIST_ROW_HEIGHT) rowHeightRef.current[mode] = height;
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: Asset | TilePair }) =>
      'assets' in item ? (
        <View style={styles.tileRow} onLayout={(event) => rememberRow('tiles', event.nativeEvent.layout.height)}>
          {item.assets.map((asset) => (
            <AssetTile key={asset.id} asset={asset} width={tileWidth} onPress={openAsset} />
          ))}
          {item.assets.length === 1 ? <View style={{ width: tileWidth }} /> : null}
        </View>
      ) : (
        <View style={styles.cardWrapper} onLayout={(event) => rememberRow('list', event.nativeEvent.layout.height)}>
          <AssetCard asset={item} onPress={openAsset} />
        </View>
      ),
    [rememberRow, tileWidth],
  );

  const header = (
    <View style={styles.header} onLayout={(event) => onHeaderLayout(event.nativeEvent.layout.height)}>
      <PortfolioStatsHeader stats={stats} />
      <NextMovesCarousel moves={nextMoves} />
      <CollectionToolbar
        countLabel={isFiltering ? ` · ${countLabel}` : countLabel}
        query={query}
        onChangeQuery={setQuery}
        isFiltering={isFiltering}
        onOpenMenu={() => setIsSheetOpen(true)}
        onScan={() => setScanning(true)}
        viewMode={viewMode}
        onChangeViewMode={onChangeViewMode}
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
        ref={listRef}
        // Column count stays 1. Tiles are rows of two, so switching views does not remount the list or the header.
        numColumns={1}
        data={isTiles ? pairs : visibleAssets}
        keyExtractor={(item) => ('assets' in item ? `tiles:${item.id}` : `list:${item.id}`)}
        renderItem={renderItem}
        ListHeaderComponent={header}
        onScroll={onScroll}
        onContentSizeChange={onContentSizeChange}
        scrollEventThrottle={32}
        ListEmptyComponent={
          error ? (
            <ThemedText themeColor="danger" style={styles.title}>
              Could not load assets: {error.message}
            </ThemedText>
          ) : (
            <AssetsEmptyState
              filterLabel={activeCategory === 'all' ? null : activeCategory === 'sold' ? 'Sold' : CATEGORY_LABELS[activeCategory]}
              query={query}
            />
          )
        }
        contentContainerStyle={styles.listContent}
        removeClippedSubviews={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      />
      <SerialScanModal
        visible={scanning}
        readLabel
        onScan={(code, label, labelProblem, symbol?: ScanRouteKind, companionUrl?: string) => {
          const generation = scanGeneration.current + 1;
          scanGeneration.current = generation;
          setScanning(false);
          void routeScannedCode(code, assets, () => scanGeneration.current === generation, label, labelProblem, scanDeps(db), symbol, companionUrl);
        }}
        onClose={() => {
          scanGeneration.current += 1;
          setScanning(false);
        }}
        onManual={(name) => {
          setScanning(false);
          router.push({ pathname: '/asset/new', params: name ? { name } : {} });
        }}
        hint="Point at the barcode or QR code"
      />
      <CategorySheet
        visible={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        value={activeCategory}
        onSelect={setCategory}
        counts={counts}
        total={ownedCount}
        soldCount={assets.length - ownedCount}
        accountType={accountType}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.three, paddingBottom: Spacing.two },
  title: { paddingHorizontal: Spacing.three },
  listContent: { paddingBottom: Spacing.six + Spacing.four },
  cardWrapper: { paddingHorizontal: Spacing.three },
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
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  tileRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.three,
    gap: TILE_GAP,
    paddingBottom: 10,
  },
});
