import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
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
  const tr = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const panel = describeMaintenancePanel(items, summary, today, tr);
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
        eyebrow={t('maintenance.eyebrow')}
        title={t('tabs.maintenance')}
        trailing={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('maintenance.scheduleA11y')}
            android_ripple={ripple}
            onPress={() => setScheduling(true)}
            style={[styles.schedule, { borderColor: colors.border }]}>
            <Text style={[styles.scheduleLabel, { color: colors.text }]}>{t('maintenance.schedule')}</Text>
          </Pressable>
        }
      />
      <SegmentedTabs
        options={[
          { id: 'open', label: t('maintenance.open') },
          { id: 'completed', label: t('maintenance.completed') },
        ]}
        value={queue}
        onChange={setQueue}
      />
      <StatPanel
        headline={panel.headline}
        caption={panel.caption}
        stats={[
          { label: t('maintenance.overdue'), value: String(summary.overdue), color: summary.overdue > 0 ? colors.danger : undefined },
          { label: t('maintenance.next30'), value: String(summary.dueSoon) },
          { label: t('maintenance.completed'), value: String(summary.completed) },
        ]}
      />
      <View style={styles.links}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('maintenance.coverage')}
          android_ripple={ripple}
          onPress={() => router.push('/coverage')}
          style={({ pressed }) => [styles.coverageLink, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={styles.coverageText}>
            <ThemedText style={styles.coverageTitle}>{t('maintenance.coverage')}</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.coverageSub}>
              {t('maintenance.coverageSub')}
            </ThemedText>
          </View>
          <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={16} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('maintenance.recallA11y')}
          android_ripple={ripple}
          onPress={() => router.push('/recalls')}
          style={({ pressed }) => [styles.coverageLink, { borderColor: colors.border, opacity: pressed ? 0.7 : 1 }]}>
          <View style={styles.coverageText}>
            <ThemedText style={styles.coverageTitle}>{t('maintenance.recalls')}</ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.coverageSub}>
              {t('maintenance.recallsSub')}
            </ThemedText>
          </View>
          <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} tintColor={colors.textMuted} size={16} />
        </Pressable>
      </View>
    </View>
  );

  const emptyState = error ? (
    <StudioEmptyState title={t('maintenance.couldNotLoad')} hint={error.message} />
  ) : queue === 'completed' ? (
    <StudioEmptyState title={t('maintenance.nothingCompleted')} hint={t('maintenance.nothingCompletedHint')} />
  ) : (
    <StudioEmptyState
      title={t('maintenance.nothingScheduled')}
      hint={t('maintenance.nothingScheduledHint')}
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
                {t(`maintenance.section${section.key.charAt(0).toUpperCase()}${section.key.slice(1)}`)}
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
