import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { FactStrip } from '@/components/FactStrip';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { receiptFileStates, type PackClass } from '@/domain/records/recordClass';
import { taxRegionFor, taxTitle } from '@/domain/tax/taxRegions';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { isClaimable } from '@/features/tax/taxStatus';
import { isFileOnDevice } from '@/lib/mediaStorage';
import { formatMoney } from '@/lib/money';
import type { Asset, VaultDocument } from '@/types/asset';

import { RecordsPackSheet } from './components/RecordsPackSheet';
import { SelectableAssetRow } from './components/SelectableAssetRow';
import { SelectionBar } from './components/SelectionBar';
import { recordsEmptyCopy } from './recordsCopy';
import { recordAssets, showRecords, summariseRecords, type RecordsShow } from './recordsSummary';

const NO_SELECTION: ReadonlySet<string> = new Set();

interface RecordsViewProps {
  /** The file this tab lists: Work / Business or School / Kids. Both behave identically. */
  recordClass: PackClass;
  assets: readonly Asset[];
  documents: readonly VaultDocument[];
}

/**
 * The records for one file: only the items the owner filed as Work / Business, or as School / Kids. It totals what
 * they recorded, shows which items have a receipt on file, can narrow the list to the items marked claimable, and
 * has one job: pick items and preview and export a records pack. Nothing here decides what is claimable; that
 * stays with the owner and their accountant.
 */
export function RecordsView({ recordClass, assets, documents }: RecordsViewProps) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(NO_SELECTION);
  const [show, setShow] = useState<RecordsShow>('all');
  const [packOpen, setPackOpen] = useState(false);

  const filed = recordAssets(assets, recordClass);
  const claimableCount = filed.filter(isClaimable).length;
  const items = showRecords(filed, show);
  // A receipt counts only when its file is really on this device. A record that outlived its file does not.
  const receiptStates = receiptFileStates(items, documents, isFileOnDevice);
  const receiptIds = new Set(items.filter((item) => receiptStates.get(item.id) === 'present').map((item) => item.id));
  const missingCount = items.filter((item) => receiptStates.get(item.id) === 'missing').length;
  const summary = summariseRecords(items, receiptIds);
  const picked = items.filter((item) => selectedIds.has(item.id));

  const toggle = (asset: Asset) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(asset.id)) next.add(asset.id);
      return next;
    });

  const empty = recordsEmptyCopy(recordClass, filed.length === 0 ? 'all' : show);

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
      {filed.length > 0 ? (
        <ChoiceChips
          options={[
            { value: 'all', label: `All · ${filed.length}` },
            { value: 'claimable', label: `Claimable · ${claimableCount}` },
          ]}
          selected={show}
          onSelect={setShow}
        />
      ) : null}
      <Text style={[styles.caption, { color: colors.textMuted }]}>
        Totals of the figures you entered. Tap items to include them in a records pack.{' '}
        <Text
          accessibilityRole="link"
          accessibilityLabel="Open the tax summary"
          style={{ color: colors.accent }}
          onPress={() => router.push({ pathname: '/tax-summary', params: { scope: recordClass } })}>
          Tax summary
        </Text>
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
          <SelectableAssetRow
            asset={item}
            isSelected={selectedIds.has(item.id)}
            receipt={receiptStates.get(item.id) ?? 'none'}
            onToggle={toggle}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={<StudioEmptyState title={empty.title} hint={empty.hint} />}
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
      <RecordsPackSheet
        visible={packOpen}
        onClose={() => setPackOpen(false)}
        assets={picked}
        documents={documents}
        recordClass={recordClass}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { flex: 1 },
  header: { gap: Spacing.three, paddingHorizontal: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.three },
  caption: { fontSize: 12, lineHeight: 17 },
  content: { paddingBottom: Spacing.three },
});
