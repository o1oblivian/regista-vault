import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/Card';
import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/PrimaryButton';
import { RedRule } from '@/components/RedRule';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedView } from '@/components/ThemedView';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { useAssets, useDocuments } from '@/db/hooks';
import { assetIdsWithReceipt, shareNoun } from '@/domain/records/recordClass';
import { taxTitle } from '@/domain/tax/taxRegions';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { EXPORT_NOTICE } from '@/features/records/disclaimers';
import { RECORD_SCOPES, parseScope, scopeAssets, type RecordScope } from '@/features/records/recordScope';
import { buildClaimSummary, groupHeading, unmarkedNote, type ClaimGroup, type ClaimLine } from '@/features/tax/claimSummary';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import { shareTaxSummaryCsv } from '@/services/export/taxSummaryService';

const money = (amount: number, currency: string): string => formatMoney(amount, currency, true);

function GroupCard({ group }: { group: ClaimGroup }) {
  const colors = useTheme();
  const tax = taxTitle(group.region.name);
  return (
    <Card style={styles.group}>
      <Text style={[styles.groupTitle, { color: colors.text }]}>{groupHeading(group)}</Text>
      <InfoRow label="Items marked claimable" value={String(group.lines.length)} />
      <InfoRow label="Price paid" value={money(group.totalPaid, group.currency)} />
      <InfoRow label="Claimable amount (your share of use)" value={money(group.claimableSpend, group.currency)} />
      <InfoRow label={`${tax} on receipts`} value={group.taxRecorded > 0 ? money(group.taxRecorded, group.currency) : 'Not recorded'} />
      {group.taxRecorded > 0 ? <InfoRow label={`Claimable ${tax} (your share of use)`} value={money(group.claimableTax, group.currency)} /> : null}
      {group.withoutTax > 0 ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {group.withoutTax} {group.withoutTax === 1 ? 'item has' : 'items have'} no {group.region.name} amount, so the {group.region.name} total is
          short by those.
        </Text>
      ) : null}
      {group.withoutReceipt > 0 ? (
        <Text style={[styles.note, { color: colors.textMuted }]}>
          {group.withoutReceipt} {group.withoutReceipt === 1 ? 'item has' : 'items have'} no receipt on file.
        </Text>
      ) : null}
      <View style={styles.lines}>
        {group.lines.map((line) => (
          <LineRow key={line.asset.id} line={line} />
        ))}
      </View>
    </Card>
  );
}

function LineRow({ line }: { line: ClaimLine }) {
  const colors = useTheme();
  const ripple = useRipple();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${line.asset.name}`}
      android_ripple={ripple}
      onPress={() => router.push({ pathname: '/asset/[id]', params: { id: line.asset.id } })}
      style={({ pressed }) => [styles.line, { borderTopColor: colors.border, opacity: pressed ? 0.75 : 1 }]}>
      <View style={styles.lineText}>
        <Text style={[styles.lineName, { color: colors.text }]} numberOfLines={2}>
          {line.asset.name}
        </Text>
        <Text style={[styles.lineMeta, { color: colors.textSecondary }]} numberOfLines={1}>
          {line.asset.purchaseDate} · {line.businessUse}% {shareNoun(line.asset.recordClass)}{line.hasReceipt ? '' : ' · no receipt'}
        </Text>
      </View>
      <View style={styles.amounts}>
        <Text style={[styles.lineAmount, { color: colors.text }]}>{money(line.claimableSpend, line.currency)}</Text>
        {line.claimableTax !== undefined ? (
          <Text style={[styles.lineMeta, { color: colors.textSecondary }]}>
            {taxTitle(line.region.name)} {money(line.claimableTax, line.currency)}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * Everything the owner marked "Tax deductible / claimable", by the country whose tax applies and the currency it
 * was paid in, with an export for a spreadsheet or an accountant. It can cover everything, only Work / Business,
 * or only School / Kids; the Work and School lists open it already narrowed to their file. It adds up what was
 * entered; it never decides what can be claimed.
 */
export default function TaxSummaryScreen() {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ scope?: string }>();
  const { data: assets, isLoading } = useAssets();
  const { data: documents } = useDocuments();
  const [exporting, setExporting] = useState(false);
  const [scope, setScope] = useState<RecordScope>(parseScope(params.scope));

  const summary = useMemo(() => {
    const inScope = scopeAssets(assets ?? [], { scope, claimableOnly: false });
    return buildClaimSummary(inScope, assetIdsWithReceipt(inScope, documents ?? []));
  }, [assets, documents, scope]);
  const unmarked = unmarkedNote(summary.unmarked, scope);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await shareTaxSummaryCsv(summary, scope);
      haptics.success();
    } catch (error) {
      Alert.alert('Could not export', errorMessage(error));
    } finally {
      setExporting(false);
    }
  };

  if (isLoading) return <ActivityIndicator style={styles.screen} />;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Spacing.six + insets.bottom }]} showsVerticalScrollIndicator={false}>
        <View style={styles.intro}>
          <Text style={[styles.title, { color: colors.text }]}>Tax deductible / claimable</Text>
          <RedRule />
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Items you marked as ones you intend to claim, grouped by the country whose tax applies and the currency you paid in. Amounts are never
            converted, so each total stays in its own currency.
          </Text>
          <ChoiceChips options={RECORD_SCOPES} selected={scope} onSelect={setScope} />
        </View>
        {summary.groups.length === 0 ? (
          <StudioEmptyState
            title="Nothing marked yet"
            hint="Open an item, choose Edit tax & claim, and turn on Tax deductible / claimable. It then appears here."
          />
        ) : (
          summary.groups.map((group) => <GroupCard key={group.key} group={group} />)
        )}
        {unmarked !== '' ? <Text style={[styles.note, { color: colors.textMuted }]}>{unmarked}</Text> : null}
        {summary.itemCount > 0 ? <PrimaryButton label="Export CSV" onPress={exportCsv} loading={exporting} /> : null}
        <Text style={[styles.note, { color: colors.textMuted }]}>{EXPORT_NOTICE}</Text>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, gap: Spacing.four },
  intro: { gap: Spacing.two },
  title: { ...Typography.heading, fontSize: 20 },
  body: { fontSize: 14, lineHeight: 20 },
  note: { fontSize: 12, lineHeight: 17 },
  group: { gap: Spacing.two, paddingBottom: Spacing.three },
  groupTitle: { ...Typography.heading, fontSize: 16 },
  lines: { marginTop: Spacing.two },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lineText: { flex: 1, minWidth: 0, gap: 2 },
  lineName: { fontSize: 15 },
  lineMeta: { ...Typography.tabular, fontSize: 12 },
  amounts: { alignItems: 'flex-end', gap: 2 },
  lineAmount: { fontFamily: HEADING_FONT, ...Typography.tabular, fontSize: 14 },
});
