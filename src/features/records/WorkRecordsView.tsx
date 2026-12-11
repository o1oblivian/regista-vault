import { useActiveCurrency } from '@/db/hooks';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { FactStrip } from '@/components/FactStrip';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { taxRegionFor, taxTitle } from '@/features/tax/taxRegions';
import { isFileOnDevice } from '@/lib/media-storage';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { RecordsPackSheet } from './components/RecordsPackSheet';
import { SelectableAssetRow } from './components/SelectableAssetRow';
import { SelectionBar } from './components/SelectionBar';
import { receiptFileStates } from './recordClass';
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
  // A receipt counts only when its file is really on this device. A record that outlived its file does not.
  const receiptStates = receiptFileStates(items, documents, isFileOnDevice);
  const receiptIds = new Set(items.filter((item) => receiptStates.get(item.id) === 'present').map((item) => item.id));
  const missingCount = items.filter((item) => receiptStates.get(item.id) === 'missing').length;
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
      <FactStrip
        facts={[
          { label: 'Total spend', value: formatMoney(summary.totalSpend, currency), note: `${summary.count} ${summary.count === 1 ? 'item' : 'items'}` },
          {
            label: `${taxTitle(taxRegionFor(currency).name)} on receipts`,
            value: formatMoney(summary.gstRecorded, currency),
            note: `Entered for ${summary.gstEntered} of ${summary.count}`,
          },
          {
            label: 'Receipts on file',
            value: `${summary.withReceipt} of ${summary.count}`,
            note: missingCount > 0 ? `${missingCount} ${missingCount === 1 ? 'file' : 'files'} missing` : undefined,
          },
        ]}
      />
      <Text style={[styles.caption, { color: colors.textMuted }]}>
        Totals of the figures you entered. Tap items to include them in a records pack.
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Open the tax summary" hitSlop={8} onPress={() => router.push('/tax-summary')}>
        <Text style={[styles.link, { color: colors.accent }]}>TAX DEDUCTIBLE / CLAIMABLE SUMMARY</Text>
      </Pressable>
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
          <SelectableAssetRow
            asset={item}
            isSelected={selectedIds.has(item.id)}
            receipt={receiptStates.get(item.id) ?? 'none'}
            onToggle={toggle}
          />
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
  caption: { fontSize: 12, lineHeight: 17 },
  link: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.6 },
  content: { paddingBottom: Spacing.three },
});
