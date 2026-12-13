import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LABEL_FONT, useTheme } from '@/core/theme';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { EXPORT_NOTICE } from '@/features/records/disclaimers';
import { RECORD_SCOPES, WHOLE_COLLECTION, scopeAssets, scopeLabel, type ScopeFilter } from '@/features/records/recordScope';
import type { Asset } from '@/types/asset';

interface CollectionExportSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Every item in the collection. The sheet counts what the chosen scope covers. */
  assets: readonly Asset[];
  exporting: boolean;
  onExport: (filter: ScopeFilter) => void;
}

/**
 * Chooses what the spreadsheet holds before it is written: everything, only Work / Business, or only School /
 * Kids, and optionally only the items marked claimable. The count updates as the choice changes, so the owner
 * sees exactly how many rows will go.
 */
export function CollectionExportSheet({ visible, onClose, assets, exporting, onExport }: CollectionExportSheetProps) {
  const colors = useTheme();
  const [filter, setFilter] = useState<ScopeFilter>(WHOLE_COLLECTION);
  const count = scopeAssets(assets, filter).length;

  return (
    <BottomSheet visible={visible} title="Export to CSV" onClose={exporting ? () => undefined : onClose}>
      <Text style={[styles.lede, { color: colors.textSecondary }]}>
        Choose which items go in the spreadsheet. Receipts and other documents stay on your device.
      </Text>

      <View style={styles.block}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Include</Text>
        <ChoiceChips options={RECORD_SCOPES} selected={filter.scope} onSelect={(scope) => setFilter((current) => ({ ...current, scope }))} />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={[styles.switchTitle, { color: colors.text }]}>Claimable only</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>Only items marked Tax deductible / claimable.</Text>
        </View>
        <Switch
          accessibilityLabel="Claimable items only"
          value={filter.claimableOnly}
          onValueChange={(claimableOnly) => setFilter((current) => ({ ...current, claimableOnly }))}
          trackColor={{ true: colors.accent }}
        />
      </View>

      <Text style={[styles.count, { color: colors.text }]} accessibilityLiveRegion="polite">
        {scopeLabel(filter)} · {count} {count === 1 ? 'item' : 'items'}
      </Text>
      <PrimaryButton
        label={count === 0 ? 'Nothing to export' : `Export ${count} ${count === 1 ? 'item' : 'items'}`}
        onPress={() => onExport(filter)}
        loading={exporting}
        disabled={count === 0 || exporting}
      />
      <Text style={[styles.notice, { color: colors.textMuted }]}>{EXPORT_NOTICE}</Text>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  lede: { fontSize: 14, lineHeight: 20 },
  block: { gap: 12 },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  switchText: { flex: 1, gap: 2 },
  switchTitle: { fontSize: 16 },
  hint: { fontSize: 13, lineHeight: 18 },
  count: { fontSize: 14 },
  notice: { fontSize: 11, lineHeight: 16 },
});
