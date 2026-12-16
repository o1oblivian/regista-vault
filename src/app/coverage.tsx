import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StatPanel } from '@/components/StatPanel';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedView } from '@/components/ThemedView';
import { ToneBadge } from '@/components/ToneBadge';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, Spacing, Typography, useTheme, type ToneName } from '@/core/theme';
import { useOwnAssets } from '@/db/hooks';
import { CoverageSheet } from '@/features/coverage/CoverageSheet';
import { rankCoverage, summarizeCoverage, type CoverageRow } from '@/features/coverage/coverageStatus';
import { useRecallWatch } from '@/features/recalls/useRecallWatch';
import { todayIso } from '@/lib/dates';

interface Section {
  key: string;
  title: string;
  data: CoverageRow[];
}

function sectionsOf(rows: readonly CoverageRow[]): Section[] {
  const groups: Section[] = [
    { key: 'action', title: 'Needs action', data: rows.filter((row) => row.status.needsAction) },
    { key: 'covered', title: 'Covered', data: rows.filter((row) => !row.status.needsAction && row.status.warranty === 'covered') },
    { key: 'expired', title: 'Warranty ended', data: rows.filter((row) => !row.status.needsAction && row.status.warranty === 'expired') },
    { key: 'unknown', title: 'No warranty date', data: rows.filter((row) => !row.status.needsAction && row.status.warranty === 'unknown') },
  ];
  return groups.filter((group) => group.data.length > 0);
}

const WARRANTY_TONE: Record<CoverageRow['status']['warranty'], ToneName> = {
  covered: 'success',
  ending: 'warning',
  expired: 'danger',
  unknown: 'accent',
};

const SERVICE_TONE = { overdue: 'danger', soon: 'warning', ok: 'accent', none: 'accent' } as const satisfies Record<CoverageRow['status']['service'], ToneName>;

function CoverageItem({ row, onPress }: { row: CoverageRow; onPress: () => void }) {
  const colors = useTheme();
  const ripple = useRipple();
  const { asset, status } = row;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${asset.name}. ${status.warrantyLabel}. ${status.serviceLabel}`}
      android_ripple={ripple}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: colors.backgroundElement, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
      ]}>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
        {asset.name}
      </Text>
      <View style={styles.badges}>
        <ToneBadge label={status.warrantyLabel} tone={WARRANTY_TONE[status.warranty]} />
        {status.service !== 'none' ? <ToneBadge label={status.serviceLabel} tone={SERVICE_TONE[status.service]} /> : null}
      </View>
    </Pressable>
  );
}

/** Every item's warranty and service standing, most urgent first, plus a quiet door to recall watch. */
export default function CoverageScreen() {
  const colors = useTheme();
  const ripple = useRipple();
  const insets = useSafeAreaInsets();
  const { data, isLoading } = useOwnAssets();
  const assets = useMemo(() => data ?? [], [data]);
  const rows = useMemo(() => rankCoverage(assets, todayIso()), [assets]);
  const summary = useMemo(() => summarizeCoverage(rows), [rows]);
  const sections = useMemo(() => sectionsOf(rows), [rows]);
  const recalls = useRecallWatch(assets, false);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = openId ? assets.find((asset) => asset.id === openId) : undefined;

  if (isLoading) return <ActivityIndicator style={styles.screen} color={colors.accent} />;

  const attention = rows.filter((row) => row.status.needsAction).length;
  const header = (
    <View style={styles.header}>
      <StatPanel
        headline={attention === 0 ? 'Nothing needs action' : `${attention} ${attention === 1 ? 'item needs' : 'items need'} action`}
        caption="Warranties ending within 90 days, and services due within 30 days or overdue."
        stats={[
          { label: 'Ending soon', value: String(summary.ending), color: summary.ending > 0 ? colors.warning : undefined },
          { label: 'Overdue', value: String(summary.serviceOverdue), color: summary.serviceOverdue > 0 ? colors.danger : undefined },
          { label: 'Covered', value: String(summary.covered) },
        ]}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={recalls.matches.length > 0 ? `Recall watch, ${recalls.matches.length} possible matches` : 'Recall watch'}
        android_ripple={ripple}
        onPress={() => router.push('/recalls')}
        style={({ pressed }) => [
          styles.recall,
          { backgroundColor: colors.backgroundElement, borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
        ]}>
        <View style={styles.recallText}>
          <Text style={[styles.recallTitle, { color: colors.text }]}>Recall watch</Text>
          <Text style={[styles.recallSub, { color: recalls.matches.length > 0 ? colors.danger : colors.textSecondary }]}>
            {recalls.matches.length > 0
              ? `${recalls.matches.length} possible ${recalls.matches.length === 1 ? 'match' : 'matches'} to review`
              : 'Check your items against ACCC and CPSC notices'}
          </Text>
        </View>
        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={16} />
      </Pressable>
    </View>
  );

  return (
    <ThemedView style={styles.screen}>
      <SectionList
        sections={sections}
        keyExtractor={(row) => row.asset.id}
        renderItem={({ item }) => (
          <View style={styles.rowWrap}>
            <CoverageItem row={item} onPress={() => setOpenId(item.asset.id)} />
          </View>
        )}
        renderSectionHeader={({ section }) => (
          <Text style={[styles.section, { color: section.key === 'action' ? colors.danger : colors.text }]} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={<StudioEmptyState title="No items yet" hint="Add an item and its warranty and service dates are tracked here." />}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.content, { paddingBottom: Spacing.five + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      />
      {open ? <CoverageSheet asset={open} onClose={() => setOpenId(null)} /> : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six },
  header: { gap: Spacing.three },
  section: { ...Typography.heading, fontSize: 18, paddingTop: Spacing.four, paddingBottom: Spacing.two },
  rowWrap: { paddingBottom: Spacing.two },
  row: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  name: { fontFamily: HEADING_FONT, fontSize: 15, lineHeight: 20 },
  badges: { gap: Spacing.one + 2 },
  recall: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three },
  recallText: { flex: 1, gap: 2 },
  recallTitle: { fontFamily: HEADING_FONT, fontSize: 15, lineHeight: 20 },
  recallSub: { fontSize: 13, lineHeight: 18 },
});
