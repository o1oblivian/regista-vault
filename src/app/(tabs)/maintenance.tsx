import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/ScreenHeader';
import { StatPanel } from '@/components/StatPanel';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useMaintenanceItems } from '@/db/hooks';
import { MaintenanceRow } from '@/features/maintenance/components/MaintenanceRow';
import {
  describeMaintenancePanel,
  groupMaintenance,
  summarizeMaintenance,
} from '@/features/maintenance/logic/groupMaintenance';
import { todayIso } from '@/lib/dates';
import type { MaintenanceItem } from '@/types/asset';

const NO_ITEMS: MaintenanceItem[] = [];

function openAsset(item: MaintenanceItem) {
  router.push({ pathname: '/asset/[id]', params: { id: item.assetId } });
}

function completeItem(item: MaintenanceItem) {
  router.push({ pathname: '/maintenance/complete/[id]', params: { id: item.id } });
}

function editReminders(item: MaintenanceItem) {
  router.push({ pathname: '/reminder/[id]', params: { id: item.id } });
}

/** Service schedule across every item, live from SQLite. */
export default function MaintenanceScreen() {
  const colors = useTheme();
  const ripple = useRipple();
  const { data, error, isLoading } = useMaintenanceItems();
  const items = data ?? NO_ITEMS;
  const summary = summarizeMaintenance(items);
  const sections = groupMaintenance(items);
  const panel = describeMaintenancePanel(items, summary, todayIso());

  const header = (
    <View style={styles.header}>
      <ScreenHeader eyebrow="Service schedule" title="Maintenance" />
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
  ) : (
    <StudioEmptyState
      title="Nothing scheduled"
      hint="Set a service interval on an item and its next service appears here."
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
                <MaintenanceRow item={item} onOpenAsset={openAsset} onComplete={completeItem} onEditReminders={editReminders} />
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
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.two },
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
