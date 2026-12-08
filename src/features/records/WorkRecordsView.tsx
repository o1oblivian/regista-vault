import { useActiveCurrency } from '@/db/hooks';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { FactStrip } from '@/components/FactStrip';
import { RedRule } from '@/components/RedRule';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { DISPLAY_FONT, Spacing, useTheme } from '@/core/theme';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { RecordsPackSheet } from './components/RecordsPackSheet';
import { SelectableAssetRow } from './components/SelectableAssetRow';
import { SelectionBar } from './components/SelectionBar';
import { assetIdsWithReceipt } from './recordClass';
import { summariseWork, workAssets } from './workSummary';

const NO_SELECTION: ReadonlySet<string> = new Set();

/**
 * Work Records: only the items the owner filed as Work / Business. It totals what they recorded, shows which
 * items have a receipt on file, and has one job: pick items and preview and export a records pack. Nothing here
 * decides what is claimable; that stays with the owner and their accountant.
 */
export function WorkRecordsView({ assets, documents }: { assets: readonly Asset[]; documents: readonly VaultDocument[] }) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(NO_SELECTION);
  const [packOpen, setPackOpen] = useState(false);

  const items = workAssets(assets);
  const receiptIds = assetIdsWithReceipt(items, documents);
  const summary = summariseWork(items, receiptIds);
  const picked = items.filter((item) => selectedIds.has(item.id));

  const toggle = (asset: Asset) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(asset.id)) next.add(asset.id);
      return next;
    });

  const header = (
    <View style={styles.header}>
      <View style={styles.titleBlock}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          Work records
        </Text>
        <RedRule />
      </View>
      <FactStrip
        facts={[
          { label: 'Total spend', value: formatMoney(summary.totalSpend, currency, true), note: `${summary.count} ${summary.count === 1 ? 'item' : 'items'}` },
          {
            label: 'GST on receipts',
            value: formatMoney(summary.gstRecorded, currency, true),
            note: `As entered · ${summary.gstEntered} of ${summary.count}`,
          },
          { label: 'Receipts on file', value: `${summary.withReceipt} of ${summary.count}` },
        ]}
      />
      <Text style={[styles.caption, { color: colors.textMuted }]}>
        Totals of the figures you entered. Tap a row to include it, then preview the pack before you export it.
      </Text>
    </View>
  );

  return (
    <View style={styles.screen}>
      <FlatList
        style={styles.list}
        data={items}
        extraData={selectedIds}
        keyExtractor={(asset) => asset.id}
        renderItem={({ item }) => (
          <SelectableAssetRow asset={item} isSelected={selectedIds.has(item.id)} hasReceipt={receiptIds.has(item.id)} onToggle={toggle} />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <StudioEmptyState
            title="No work records yet"
            hint="File an item as Work / Business when you add or edit it, and it will appear here. Tap + below to add one."
          />
        }
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      />
      {items.length > 0 ? (
        <SelectionBar
          selectedCount={picked.length}
          receiptCount={items.filter((item) => receiptIds.has(item.id)).length}
          onSelectWithReceipts={() => setSelectedIds(new Set(items.filter((item) => receiptIds.has(item.id)).map((item) => item.id)))}
          onClear={() => setSelectedIds(NO_SELECTION)}
          onCreate={() => setPackOpen(true)}
        />
      ) : null}
      <RecordsPackSheet visible={packOpen} onClose={() => setPackOpen(false)} assets={picked} documents={documents} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { flex: 1 },
  header: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.three },
  titleBlock: { gap: Spacing.two },
  title: { fontFamily: DISPLAY_FONT, fontSize: 18, letterSpacing: 2, textTransform: 'uppercase' },
  caption: { fontSize: 12, lineHeight: 17 },
  content: { paddingBottom: Spacing.three },
});
