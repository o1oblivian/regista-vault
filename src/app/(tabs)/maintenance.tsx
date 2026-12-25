import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { StatPanel } from '@/components/StatPanel';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useRipple } from '@/components/useRipple';
import { Control, HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useMaintenanceItems } from '@/db/hooks';
import { LogDoneSheet } from '@/features/maintenance/components/LogDoneSheet';
import { MaintenanceRow } from '@/features/maintenance/components/MaintenanceRow';
import { ScheduleSheet } from '@/features/maintenance/components/ScheduleSheet';
import { TaskSheet } from '@/features/maintenance/components/TaskSheet';
import {
  describeMaintenancePanel,
  groupMaintenance,
  summarizeMaintenance,
  type MaintenanceQueue,
} from '@/features/maintenance/logic/groupMaintenance';
import { todayIso } from '@/lib/dates';
import type { MaintenanceItem } from '@/types/asset';

const NO_ITEMS: MaintenanceItem[] = [];

/** Service schedule across every item: an open queue, a completed log, and a way to schedule the next one. */
export default function MaintenanceScreen() {
  const colors = useTheme();
  const ripple = useRipple();
  const { data, error, isLoading } = useMaintenanceItems();
  const items = data ?? NO_ITEMS;
  const [queue, setQueue] = useState<MaintenanceQueue>('open');
  const [taskId, setTaskId] = useState<string | null>(null);
  const [logId, setLogId] = useState<string | null>(null);
  const [returnToTask, setReturnToTask] = useState(false);
  const [scheduling, setScheduling] = useState(false);

  const summary = summarizeMaintenance(items);
  const today = todayIso();
  const sections = groupMaintenance(items, queue, today);
  const panel = describeMaintenancePanel(items, summary, today);
  const task = taskId ? items.find((item) => item.id === taskId) : undefined;
  const logging = logId ? items.find((item) => item.id === logId) : undefined;

  const openLog = (item: MaintenanceItem, backToTask: boolean) => {
    setReturnToTask(backToTask);
    setLogId(item.id);
  };

  const closeLog = () => {
    setLogId(null);
    if (!returnToTask) setTaskId(null);
  };

  const header = (
    <View style={styles.header}>
      <ScreenHeader
        eyebrow="Service schedule"
        title="Maintenance"
        trailing={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Schedule a service"
            android_ripple={ripple}
            onPress={() => setScheduling(true)}
            style={[styles.schedule, { borderColor: colors.border }]}>
            <Text style={[styles.scheduleLabel, { color: colors.text }]}>+ Schedule</Text>
          </Pressable>
        }
      />
      <SegmentedTabs
        options={[
          { id: 'open', label: 'Open' },
          { id: 'completed', label: 'Completed' },
        ]}
        value={queue}
        onChange={setQueue}
      />
      <StatPanel
        headline={panel.headline}
        caption={panel.caption}
        stats={[
          { label: 'Overdue', value: String(summary.overdue), color: summary.overdue > 0 ? colors.danger : undefined },
          { label: 'Next 30 days', value: String(summary.dueSoon) },
          { label: 'Completed', value: String(summary.completed) },
        ]}
      />
      <View style={styles.links}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Coverage"
          android_ripple={ripple}
          onPress={() => router.push('/coverage')}
          style={({ pressed }) => [styles.coverageLink, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={styles.coverageText}>
            <ThemedText style={styles.coverageTitle}>Coverage</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.coverageSub}>
              Warranty standing and expiring cover across your items
            </ThemedText>
          </View>
          <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={16} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recall watch"
          android_ripple={ripple}
          onPress={() => router.push('/recalls')}
          style={({ pressed }) => [styles.coverageLink, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={styles.coverageText}>
            <ThemedText style={styles.coverageTitle}>Recall watch</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.coverageSub}>
              Product notices that may match an item you own
            </ThemedText>
          </View>
          <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={16} />
        </Pressable>
      </View>
    </View>
  );

  const emptyState = error ? (
    <StudioEmptyState title="Could not load maintenance" hint={error.message} />
  ) : queue === 'completed' ? (
    <StudioEmptyState title="Nothing completed" hint="Finished services are kept here, with who did the work, the cost and the receipt." />
  ) : (
    <StudioEmptyState
      title="Nothing scheduled"
      hint="Set a service, calibration, or safety inspection interval on an item and the next date appears here."
    />
  );

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        {isLoading ? (
          <ActivityIndicator style={styles.screen} color={colors.accent} />
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.rowWrapper}>
                <MaintenanceRow
                  item={item}
                  onOpen={(row) => {
                    setLogId(null);
                    setTaskId(row.id);
                  }}
                  onDone={queue === 'open' && !item.isVaultItem ? (row) => openLog(row, false) : undefined}
                />
              </View>
            )}
            renderSectionHeader={({ section }) => (
              <ThemedText
                themeColor={section.key === 'overdue' ? 'danger' : 'text'}
                style={styles.sectionTitle}
                accessibilityRole="header">
                {section.title}
              </ThemedText>
            )}
            ListHeaderComponent={header}
            ListEmptyComponent={emptyState}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          />
        )}
      </SafeAreaView>
      {task && !logging ? (
        <TaskSheet
          item={task}
          onClose={() => setTaskId(null)}
          onMarkComplete={(row) => openLog(row, true)}
        />
      ) : null}
      {logging ? <LogDoneSheet item={logging} onClose={closeLog} /> : null}
      {scheduling ? <ScheduleSheet onClose={() => setScheduling(false)} /> : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two },
  schedule: {
    height: Control.chip,
    paddingHorizontal: Control.pad,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scheduleLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2 },
  content: { paddingBottom: Spacing.six + Spacing.four },
  sectionTitle: {
    fontFamily: LABEL_FONT,
    fontSize: 12,
    letterSpacing: 1.8,
    textTransform: 'uppercase',
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.two + 2,
  },
  links: { gap: Spacing.two },
  coverageLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
  },
  coverageText: { flex: 1, gap: 2 },
  coverageTitle: { fontFamily: HEADING_FONT, fontSize: 15, lineHeight: 20 },
  coverageSub: { fontSize: 13, lineHeight: 18 },
  rowWrapper: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two + 2 },
});
