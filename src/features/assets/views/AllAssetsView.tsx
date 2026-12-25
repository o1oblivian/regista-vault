import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { ViewMode } from '@/components/ListToolbar';
import { ThemedText } from '@/components/ThemedText';
import { useRipple } from '@/components/useRipple';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetsView, useMaintenanceItems } from '@/db/hooks';
import { setAssetsView } from '@/db/repositories/preferences';
import { CATEGORY_LABELS } from '@/domain/assets/categories';
import { isSampleId } from '@/domain/assets/sampleItems';
import { isVaultItem } from '@/domain/vault/vaultPrivacy';
import { SerialScanModal } from '@/features/scan/components/SerialScanModal';
import { routeScannedCode } from '@/features/scan/routeScan';
import { scanDeps } from '@/features/scan/scanDeps';
import { FETCHING_PRODUCT_DETAILS } from '@/features/scan/scanTypes';
import type { ScanRouteKind } from '@/features/scan/scannedCode';
import { useLedger } from '@/features/subscription/usePlan';
import { todayIso } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import type { Asset, MaintenanceItem, VaultDocument } from '@/types/asset';

import { AssetCard } from '../components/AssetCard';
import { AssetTile } from '../components/AssetTile';
import { AssetsEmptyState } from '../components/AssetsEmptyState';
import { CategorySheet } from '../components/CategorySheet';
import { CollectionToolbar } from '../components/CollectionToolbar';
import { NextMovesCarousel } from '../components/NextMovesCarousel';
import { PortfolioStatsHeader } from '../components/PortfolioStatsHeader';
import { SampleItemsBanner } from '../components/SampleItemsBanner';
import { filterAssets } from '../logic/assetSelectors';
import { countByCategory, type CategoryChoice } from '../logic/categoryCounts';
import {
  LIST_ROW_HEIGHT,
  mapCollectionScroll,
  tilePairs,
  tileRowHeight,
  type TilePair,
} from '../logic/collectionScroll';
import { itemCountLabel, SAMPLE_PREVIEW_COUNT } from '../logic/countLabel';
import { portfolioForHome } from '../logic/samplePreview';
import { selectNextMoves } from '../logic/nextBestMove';
import { useSampleItems } from '../useSampleItems';

const NO_MAINTENANCE: MaintenanceItem[] = [];
const TILE_GAP = 8;

function openAsset(asset: Asset) {
  router.push({ pathname: '/asset/[id]', params: { id: asset.id } });
}

interface AllAssetsViewProps {
  assets: readonly Asset[];
  /** The same items and any in the locked Luxury Vault. Used for the headline total only. */
  everything: readonly Asset[];
  documents: readonly VaultDocument[];
  error: Error | null;
}

/**
 * The master register: the whole portfolio at a glance, one next step, then a searchable list filtered by
 * product category. Everything that adds or exports lives elsewhere (the + button, the Work tab, an item).
 */
export function AllAssetsView({ assets, everything, documents, error }: AllAssetsViewProps) {
  const db = useSQLiteContext();
  const [category, setCategory] = useState<CategoryChoice>('all');
  const [query, setQuery] = useState('');
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  /** A scanned code is being looked up. The scanner has closed, so without this the screen would look idle. */
  const [resolving, setResolving] = useState(false);
  const scanGeneration = useRef(0);
  const colors = useTheme();
  const ripple = useRipple();
  const { data: savedView } = useAssetsView();
  const [chosenView, setChosenView] = useState<ViewMode | null>(null);
  const viewMode = chosenView ?? savedView ?? 'list';
  const { width: windowWidth } = useWindowDimensions();
  const { data: maintenanceItems } = useMaintenanceItems();
  const accountType = useLedger();

  const samples = useSampleItems();
  const sampleCount = assets.filter((asset) => isSampleId(asset.id)).length;
  const ownedCount = assets.filter((asset) => asset.listingStatus !== 'sold').length;
  const counts = countByCategory(assets);
  // Any of the sixteen can be picked, even an empty one: the list then says so and the badge resets it.
  const activeCategory = category;
  const isFiltering = activeCategory !== 'all';
  const visibleAssets = useMemo(
    () => filterAssets(assets, activeCategory, query),
    [assets, activeCategory, query]
  );
  // With no real items, the total and the chart are the sample preview. One real item, and they are the owner's only.
  // The Sold archive does not change the figure. A chosen category does.
  const { stats, preview, includesLocked } = useMemo(
    () => portfolioForHome(assets, activeCategory, everything),
    [assets, activeCategory, everything],
  );
  const today = todayIso();
  // A suggestion leads to a change, and a Luxury item is changed only from inside its Vault.
  // Suggestions are about the owner's own records. Nothing is suggested for the samples, or for an empty vault.
  const nextMoves = useMemo(
    () =>
      selectNextMoves({
        assets: assets.filter((asset) => !isSampleId(asset.id) && !isVaultItem(asset)),
        maintenance: (maintenanceItems ?? NO_MAINTENANCE).filter((item) => !item.isVaultItem),
        documents: [...documents],
        today,
      }),
    [assets, maintenanceItems, documents, today]
  );

  const isTiles = viewMode === 'tiles';
  const tileWidth = (windowWidth - Spacing.three * 2 - TILE_GAP) / 2;
  const visibleSamples = visibleAssets.filter((asset) => isSampleId(asset.id)).length;
  const ownVisible = visibleAssets.length - visibleSamples;
  const countLabel =
    activeCategory === 'sold'
      ? `${visibleAssets.length} sold`
      : preview && ownVisible === 0 && visibleSamples > 0
        ? SAMPLE_PREVIEW_COUNT
        : itemCountLabel(ownVisible);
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
    setChosenView(mode);
    void setAssetsView(db, mode).catch((error: unknown) => {
      console.warn('[assets] could not save the view', errorMessage(error));
    });
  }, [db, tileWidth, viewMode]);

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
      {sampleCount > 0 ? <SampleItemsBanner count={sampleCount} onRemove={samples.remove} busy={samples.busy} /> : null}
      <PortfolioStatsHeader stats={stats} preview={preview} includesLocked={includesLocked} />
      {nextMoves.length > 0 ? <NextMovesCarousel moves={nextMoves} /> : null}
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
          android_ripple={ripple}
          hitSlop={{ top: 7, bottom: 7, left: 4, right: 4 }}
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
              onLoadSamples={() => void samples.load()}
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
          setResolving(true);
          void routeScannedCode(code, assets, () => scanGeneration.current === generation, label, labelProblem, scanDeps(db), symbol, companionUrl).finally(
            () => {
              // A newer scan, or Cancel, has already taken over the banner.
              if (scanGeneration.current === generation) setResolving(false);
            }
          );
        }}
        onClose={() => {
          scanGeneration.current += 1;
          setScanning(false);
          setResolving(false);
        }}
        onManual={(name) => {
          setScanning(false);
          router.push({ pathname: '/asset/new', params: name ? { name } : {} });
        }}
        hint="Point at the barcode or QR code"
      />
      {resolving ? (
        <View pointerEvents="box-none" style={styles.resolvingDock}>
          <View
            accessibilityLiveRegion="polite"
            style={[styles.resolving, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}>
            <ActivityIndicator color={colors.accent} />
            <Text style={[styles.resolvingText, { color: colors.text }]}>{FETCHING_PRODUCT_DETAILS}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel the lookup"
              hitSlop={10}
              onPress={() => {
                // The next result is ignored, and the lookup that was running finishes unseen.
                scanGeneration.current += 1;
                setResolving(false);
              }}>
              <Text style={[styles.resolvingCancel, { color: colors.accent }]}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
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
  resolvingDock: { position: 'absolute', left: 0, right: 0, bottom: Spacing.four, alignItems: 'center', paddingHorizontal: Spacing.three },
  resolving: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
  },
  resolvingText: { fontSize: 14 },
  resolvingCancel: { fontSize: 14, fontWeight: '600' },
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
