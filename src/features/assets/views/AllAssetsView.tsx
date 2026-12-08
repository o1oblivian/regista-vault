import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import type { ViewMode } from '@/components/ListToolbar';
import { ThemedText } from '@/components/themed-text';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { useLedger, useMaintenanceItems } from '@/db/hooks';
import { LOCAL_SCAN_DEPS, paramsForNewItem, resolveScan } from '@/features/catalog/online/scanResolution';
import { findAssets, singleConfidentMatch } from '@/features/find/findAssets';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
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
  const [category, setCategory] = useState<CategoryChoice>('all');
  const [query, setQuery] = useState('');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const colors = useTheme();
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const { width: windowWidth } = useWindowDimensions();
  const { data: maintenanceItems } = useMaintenanceItems();
  const accountType = useLedger();

  const counts = countByCategory(assets);
  // Any of the sixteen can be picked, even an empty one: the list then says so and the badge resets it.
  const activeCategory = category;
  const isFiltering = activeCategory !== 'all';
  const categoryAssets = useMemo(
    () => filterAssets(assets, activeCategory, ''),
    [assets, activeCategory]
  );
  const visibleAssets = useMemo(
    () => filterAssets(categoryAssets, 'all', query),
    [categoryAssets, query]
  );
  // Cost basis follows the category on screen. Search only narrows the rows, so typing does not move the figure.
  const stats = useMemo(() => computePortfolioStats(categoryAssets), [categoryAssets]);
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
  const countLabel = `${visibleAssets.length} ${visibleAssets.length === 1 ? 'item' : 'items'}`;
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
              filterLabel={activeCategory === 'all' ? null : CATEGORY_LABELS[activeCategory]}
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
        onScan={(code) => {
          setScanning(false);
          const exact = singleConfidentMatch(findAssets(assets, code));
          if (exact) {
            router.push({ pathname: '/asset/[id]', params: { id: exact.id } });
            return;
          }
          void resolveScan(code, LOCAL_SCAN_DEPS).then((resolved) => {
            const label = resolved.name || resolved.modelNumber || resolved.serialNumber || code;
            const shown = label.length > 80 ? `${label.slice(0, 77)}…` : label;
            Alert.alert(
              'No item has this code',
              `Nothing in this account matches “${shown}”. Add it with the details filled in?`,
              [
                { text: 'Not now', style: 'cancel' },
                {
                  text: 'Add item',
                  onPress: () => router.push({ pathname: '/asset/new', params: paramsForNewItem(resolved, code) }),
                },
              ]
            );
          });
        }}
        onClose={() => setScanning(false)}
        onManual={(name) => {
          setScanning(false);
          router.push({ pathname: '/asset/new', params: name ? { name } : {} });
        }}
        hint="Point at the serial barcode or QR label"
      />
      <CategorySheet
        visible={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        value={activeCategory}
        onSelect={setCategory}
        counts={counts}
        total={assets.length}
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
    fontSize: 10,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  tileRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.three,
    gap: TILE_GAP,
    paddingBottom: 10,
  },
});
