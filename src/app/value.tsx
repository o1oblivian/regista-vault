import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useActiveCurrency, useAssets } from '@/db/hooks';
import { formatMoney } from '@/lib/money';
import type { Asset } from '@/types/asset';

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

/** Two bars, the top one longer: the sort mark. */
function SortIcon({ color }: { color: string }) {
  return (
    <Svg width={26} height={16} viewBox="0 0 26 16">
      <Rect x={0} y={2} width={26} height={2.5} fill={color} />
      <Rect x={0} y={11} width={16} height={2.5} fill={color} />
    </Svg>
  );
}
/** Every item with what it cost, so the total on the portfolio can be traced line by line. */
export default function ValueScreen() {
  const colors = useTheme();
  const router = useRouter();
  const { data: assets, isLoading } = useAssets();
  const currency = useActiveCurrency();
  const [order, setOrder] = useState<Order>('high');
  const [isSortOpen, setIsSortOpen] = useState(false);
  const [pending, setPending] = useState<Order>('high');

  const openSort = () => {
    setPending(order);
    setIsSortOpen(true);
  };

  const sorted = useMemo(() => sortAssets(assets ?? [], order), [assets, order]);

  const total = useMemo(() => sorted.reduce((sum, asset) => sum + asset.purchasePrice, 0), [sorted]);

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
        data={sorted}
        keyExtractor={(asset) => asset.id}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={[styles.label, { color: colors.textMuted }]}>TOTAL AT PURCHASE COST</Text>
            <Text style={[styles.total, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(total, currency)}
            </Text>
            <Text style={[styles.count, { color: colors.textSecondary }]}>
              {sorted.length} {sorted.length === 1 ? 'item' : 'items'}
            </Text>
          </View>
        }
        ListEmptyComponent={<Text style={[styles.empty, { color: colors.textSecondary }]}>No items yet.</Text>}
        renderItem={({ item, index }) => (
          <Pressable
            onPress={() => open(item)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${formatMoney(item.purchasePrice, item.currency)}`}
            style={({ pressed }) => [styles.row, { borderTopColor: colors.border }, pressed && { opacity: 0.6 }]}>
            <Text style={[styles.rank, { color: colors.brand }]}>{String(index + 1).padStart(2, '0')}</Text>
            {item.photoUrl ? (
              <Image
                source={{ uri: item.photoUrl }}
                style={[styles.thumb, { backgroundColor: colors.backgroundElement }]}
                contentFit="cover"
              />
            ) : (
              <View style={[styles.thumb, { backgroundColor: colors.backgroundElement }]} />
            )}
            <View style={styles.names}>
              <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
                {item.name}
              </Text>
              {item.brand ? (
                <Text style={[styles.brand, { color: colors.textSecondary }]} numberOfLines={1}>
                  {item.brand}
                </Text>
              ) : null}
            </View>
            <Text style={[styles.amount, { color: colors.text }]}>{formatMoney(item.purchasePrice, item.currency)}</Text>
          </Pressable>
        )}
      />
      <Modal visible={isSortOpen} animationType="slide" transparent onRequestClose={() => setIsSortOpen(false)}>
        <View style={styles.backdrop}>
          <Pressable style={styles.backdropTap} onPress={() => setIsSortOpen(false)} accessibilityLabel="Close sort" />
          <View style={[styles.sheet, { backgroundColor: colors.background }]}>
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>SORT</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} onPress={() => setIsSortOpen(false)} style={styles.sheetClose}>
                <Svg width={22} height={22} viewBox="0 0 22 22">
                  <Rect x={-2} y={10} width={26} height={2} fill={colors.text} rotation={45} origin="11, 11" />
                  <Rect x={-2} y={10} width={26} height={2} fill={colors.text} rotation={-45} origin="11, 11" />
                </Svg>
              </Pressable>
            </View>
            {ORDERS.map((option) => {
              const selected = option.id === pending;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setPending(option.id)}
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
                onPress={() => {
                  setOrder(pending);
                  setIsSortOpen(false);
                }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six },
  header: { gap: 6, paddingBottom: Spacing.three },
  label: { ...Typography.micro },
  total: { ...Typography.display, fontSize: 36, lineHeight: 46 },
  count: { fontSize: 14 },
  sortButton: { paddingHorizontal: Spacing.two + 2, paddingVertical: Spacing.two },
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  backdropTap: { flex: 1 },
  sheet: { paddingBottom: Spacing.three },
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
  sheetFoot: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three, marginTop: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth },
  rank: { width: 24, fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  thumb: { width: 48, height: 48 },
  names: { flex: 1, gap: 2 },
  name: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  brand: { fontSize: 13 },
  amount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  empty: { textAlign: 'center', paddingVertical: Spacing.five },
});
