import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { PrimaryButton } from '@/components/PrimaryButton';
import { SheetModal } from '@/components/SheetModal';
import { ThemedView } from '@/components/ThemedView';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency, useAssets, useAssetsIncludingVault } from '@/db/hooks';
import { CATEGORY_SHORT_LABELS } from '@/domain/assets/categories';
import { isSampleId } from '@/domain/assets/sampleItems';
import { AssetCard } from '@/features/assets/components/AssetCard';
import { CategoryBasis } from '@/features/assets/components/CategoryBasis';
import { CostBasisTotal } from '@/features/assets/components/CostBasisTotal';
import { YearStrip } from '@/features/assets/components/YearStrip';
import { ownedAssets } from '@/features/assets/logic/assetSelectors';
import { isSamplePreview, LOCKED_VAULT_BASIS, RECORDED_COST_BASIS, SAMPLE_PREVIEW_BASIS } from '@/features/assets/logic/samplePreview';
import { computeCategoryBreakdown } from '@/features/assets/logic/categoryBreakdown';
import {
  bandsByYear,
  costBasisYears,
  inCategory,
  inCostBasisYear,
  type CostBasisYear,
} from '@/features/assets/logic/costBasisView';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

type Order = 'high' | 'low' | 'new' | 'name';

const ORDERS: { id: Order; label: string }[] = [
  { id: 'high', label: 'Price high to low' },
  { id: 'low', label: 'Price low to high' },
  { id: 'new', label: "What's new" },
  { id: 'name', label: 'Name A to Z' },
];

function sortAssets(assets: readonly Asset[], order: Order): Asset[] {
  const list = [...assets];
  switch (order) {
    case 'high':
      return list.sort((a, b) => b.purchasePrice - a.purchasePrice);
    case 'low':
      return list.sort((a, b) => a.purchasePrice - b.purchasePrice);
    case 'new':
      return list.sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate));
    case 'name':
      return list.sort((a, b) => a.name.localeCompare(b.name));
  }
}

/** The category a link asked for (`/value?category=watches`), or null when the link names none or an unknown one. */
function categoryFromParam(param: string | string[] | undefined): AssetCategory | null {
  const value = Array.isArray(param) ? param[0] : param;
  return ASSET_CATEGORIES.find((category) => category === value) ?? null;
}

function itemCount(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

type BasisRow =
  | { key: string; kind: 'year'; year: string; count: number; total: number }
  | { key: string; kind: 'asset'; asset: Asset };

/** Year bands only when more than one year is in view. One year needs no extra heading. */
function basisRows(assets: readonly Asset[], grouped: boolean): BasisRow[] {
  const items = assets.map((asset): BasisRow => ({ key: asset.id, kind: 'asset', asset }));
  if (!grouped) return items;
  const bands = bandsByYear(assets);
  if (bands.length < 2) return items;
  return bands.flatMap((band) => [
    { key: `year-${band.year}`, kind: 'year' as const, year: band.year, count: band.count, total: band.total },
    ...band.assets.map((asset): BasisRow => ({ key: asset.id, kind: 'asset', asset })),
  ]);
}

/** Two bars, the top one longer: the sort mark. */
function SortIcon({ color }: { color: string }) {
  return (
    <Svg width={26} height={16} viewBox="0 0 26 16">
      <Rect x={0} y={2} width={26} height={2.5} fill={color} />
      <Rect x={0} y={11} width={16} height={2.5} fill={color} />
    </Svg>
  );
}
/** Every holding at its recorded purchase cost, so the cost basis can be traced line by line. */
export default function ValueScreen() {
  const colors = useTheme();
  const ripple = useRipple();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string }>();
  const { data: loaded, isLoading: listLoading } = useAssets();
  const { data: everything, isLoading: totalLoading } = useAssetsIncludingVault();
  const isLoading = listLoading || totalLoading;
  const preview = isSamplePreview(everything ?? loaded ?? []);
  // The holdings list follows the home total: samples only while the vault has nothing of the owner's.
  const assets = useMemo(() => {
    const rows = loaded ?? [];
    return preview ? rows.filter((asset) => isSampleId(asset.id)) : rows.filter((asset) => !isSampleId(asset.id));
  }, [loaded, preview]);
  const currency = useActiveCurrency();
  const [order, setOrder] = useState<Order>('high');
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [pending, setPending] = useState<Order>('high');
  const [year, setYear] = useState<CostBasisYear>('all');
  const [category, setCategory] = useState<AssetCategory | null>(() => categoryFromParam(params.category));
  const listRef = useRef<FlatList<BasisRow>>(null);

  const openSort = () => {
    setPending(order);
    setIsSortOpen(true);
  };

  const owned = useMemo(() => ownedAssets(assets ?? []), [assets]);
  const years = useMemo(() => costBasisYears(owned), [owned]);
  const yearInView: CostBasisYear = year !== 'all' && years.includes(year) ? year : 'all';
  const inYear = useMemo(() => inCostBasisYear(owned, yearInView), [owned, yearInView]);
  const visible = useMemo(() => sortAssets(inCategory(inYear, category), order), [inYear, category, order]);
  const rows = useMemo(() => basisRows(visible, yearInView === 'all'), [visible, yearInView]);
  // The whole figure counts the locked Luxury Vault too, so locking never lowers it. A category's figure does not.
  const counted = useMemo(() => {
    if (category !== null) return visible;
    const all = ownedAssets(everything ?? loaded ?? []).filter((asset) => isSampleId(asset.id) === preview);
    return inCostBasisYear(all, yearInView);
  }, [category, everything, loaded, preview, visible, yearInView]);
  const includesLocked = counted.length > visible.length;
  const total = useMemo(() => counted.reduce((sum, asset) => sum + asset.purchasePrice, 0), [counted]);
  const focused = category === null ? null : computeCategoryBreakdown(inYear).find((slice) => slice.category === category) ?? null;

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [yearInView, category]);

  const open = (asset: Asset) => router.push({ pathname: '/asset/[id]', params: { id: asset.id } });

  if (isLoading) return <ActivityIndicator style={styles.screen} />;

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Sort" hitSlop={12} onPress={openSort} style={styles.sortButton}>
              <SortIcon color={colors.text} />
            </Pressable>
          ),
        }}
      />
      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Cost basis</Text>
            <CostBasisTotal
              value={total}
              currency={currency}
              valueStyle={[styles.total, { color: colors.text }]}
              codeStyle={[styles.currency, { color: colors.textSecondary }]}
            />
            <Text style={[styles.basis, { color: colors.textMuted }]}>{preview ? SAMPLE_PREVIEW_BASIS : includesLocked ? LOCKED_VAULT_BASIS : RECORDED_COST_BASIS}</Text>
            <Text style={[styles.count, { color: colors.textSecondary }]}>
              {yearInView === 'all' ? '' : `${yearInView} · `}
              {visible.length} {visible.length === 1 ? 'holding' : 'holdings'}
            </Text>
            <YearStrip years={years} selected={yearInView} onSelect={setYear} />
            {category === null ? (
              <CategoryBasis assets={inYear} currency={currency} onSelect={setCategory} />
            ) : (
              <View style={styles.focus}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="All categories"
                  hitSlop={LINK_HIT_SLOP}
                  onPress={() => {
                    haptics.select();
                    setCategory(null);
                  }}>
                  <Text style={[styles.back, { color: colors.accent }]}>All categories</Text>
                </Pressable>
                <Text style={[styles.focusLine, { color: colors.text }]}>
                  {focused
                    ? `${CATEGORY_SHORT_LABELS[focused.category]} · ${itemCount(focused.count)} · ${formatMoney(focused.value, currency)}`
                    : `${CATEGORY_SHORT_LABELS[category]} · Nothing recorded${yearInView === 'all' ? '' : ` in ${yearInView}`}`}
                </Text>
              </View>
            )}
            <View style={styles.columns}>
              <Text style={[styles.column, { color: colors.textMuted }]}>Holding</Text>
              <Text style={[styles.column, { color: colors.textMuted }]}>Cost</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            {owned.length === 0 ? 'No items yet.' : 'Nothing recorded in this view.'}
          </Text>
        }
        renderItem={({ item }) =>
          item.kind === 'year' ? (
            <View style={styles.yearLine}>
              <Text style={[styles.year, { color: colors.text }]}>{item.year}</Text>
              <Text style={[styles.yearMeta, { color: colors.textMuted }]}>
                {`${itemCount(item.count)} · ${formatMoney(item.total, currency)}`}
              </Text>
            </View>
          ) : (
            <AssetCard asset={item.asset} onPress={open} />
          )
        }
      />
      <SheetModal
        visible={isSortOpen}
        onClose={() => setIsSortOpen(false)}
        closeLabel="Close sort"
        padded={false}
        header={
          <View style={styles.sheetHead}>
            <Text style={[styles.sheetTitle, { color: colors.text }]} accessibilityRole="header">
              SORT
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={() => setIsSortOpen(false)} style={styles.sheetClose}>
              <Svg width={22} height={22} viewBox="0 0 22 22">
                <Path d="M4 4 L18 18 M18 4 L4 18" stroke={colors.text} strokeWidth={2} strokeLinecap="square" />
              </Svg>
            </Pressable>
          </View>
        }>
        {ORDERS.map((option) => {
          const selected = option.id === pending;
          return (
            <Pressable
              key={option.id}
              onPress={() => setPending(option.id)}
              android_ripple={ripple}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              style={[styles.option, { borderTopColor: colors.border }]}>
              <Svg width={24} height={24} viewBox="0 0 24 24">
                <Circle cx={12} cy={12} r={10.5} fill="none" stroke={selected ? colors.text : colors.textMuted} strokeWidth={1.5} />
                {selected ? <Circle cx={12} cy={12} r={6} fill={colors.text} /> : null}
              </Svg>
              <Text style={[styles.optionText, { color: colors.text }]}>{option.label}</Text>
            </Pressable>
          );
        })}
        <View style={[styles.sheetFoot, { borderTopColor: colors.border }]}>
          <PrimaryButton
            label="View items"
            variant="ink"
            onPress={() => {
              setOrder(pending);
              setIsSortOpen(false);
            }}
          />
        </View>
      </SheetModal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six },
  header: { gap: Spacing.one, paddingBottom: Spacing.three },
  label: { ...Typography.serif, fontSize: 17 },
  total: { ...Typography.display, fontSize: 36, lineHeight: 44 },
  currency: { ...Typography.heading, fontSize: 14, letterSpacing: 1 },
  basis: { fontSize: 13, lineHeight: 18 },
  count: { fontSize: 13, lineHeight: 18 },
  focus: { gap: Spacing.one, marginTop: Spacing.three },
  back: { fontSize: 15, lineHeight: 20 },
  focusLine: { fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 22 },
  yearLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.one,
  },
  year: { fontFamily: HEADING_FONT, fontSize: 16, lineHeight: 22 },
  yearMeta: { fontSize: 13, lineHeight: 18 },
  columns: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: Spacing.three,
    paddingBottom: Spacing.two,
  },
  column: { ...Typography.micro },
  sortButton: { paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.two },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 64 },
  sheetTitle: { fontFamily: LABEL_FONT, fontSize: 20, letterSpacing: 2 },
  sheetClose: { position: 'absolute', right: Spacing.three, top: 20 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: Spacing.three,
    height: 60,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  optionText: { fontSize: 17 },
  sheetFoot: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, marginTop: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  empty: { textAlign: 'center', paddingVertical: Spacing.five },
});
