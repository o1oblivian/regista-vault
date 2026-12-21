import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { useBusinessProfile, useLibraryCounts, useOwnAssets } from '@/db/hooks';
import { STARTER_ITEM_LIMIT, findTier, formatTierPrice } from '@/domain/subscription/tiers';
import { useAuth } from '@/features/auth/AuthContext';
import { HouseholdSection } from '@/features/household/HouseholdSection';
import { useHousehold } from '@/features/household/useHousehold';
import type { ScopeFilter } from '@/features/records/recordScope';
import { askForReviewAfterExport } from '@/features/review/askForReview';
import { AccountSection, DeleteAccountSection, SyncBackupSection } from '@/features/settings/AccountSection';
import { BusinessNameRow } from '@/features/settings/BusinessNameRow';
import { CollectionExportSheet } from '@/features/settings/CollectionExportSheet';
import { CustomiseGroup } from '@/features/settings/CustomiseGroup';
import { ProfileHeader } from '@/features/settings/ProfileHeader';
import { ReminderScheduleRow } from '@/features/settings/ReminderScheduleRow';
import { SettingsAccordionProvider } from '@/features/settings/SettingsAccordion';
import { ReminderToggle } from '@/features/settings/ReminderToggle';
import { VaultLockToggle } from '@/features/settings/VaultLockToggle';
import { planSubtitle } from '@/features/settings/planSummary';
import { openPlanChooser } from '@/features/subscription/openPlanChooser';
import { planNeededCopy } from '@/features/subscription/planGate';
import { useActiveSubscription, useLedger } from '@/features/subscription/usePlan';
import { formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { formatBytes } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { ensureCachedFile } from '@/lib/mediaStorage';
import { confirmOwner } from '@/services/auth/biometricService';
import { supportAvailable } from '@/services/contactSupport';
import { shareCollectionCsv } from '@/services/export/exportService';
import { importCollectionFromFile } from '@/services/export/importService';
import { purchasesAvailable } from '@/services/purchases/purchasesService';

/**
 * Settings, in the order people reach for them: who you are, how the app looks, what it tells you, how it is
 * protected and backed up, your data, then the odds and ends.
 */
export default function SettingsScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: counts } = useLibraryCounts();
  const { status, user } = useAuth();
  const ownerId = status === 'signedIn' && user ? user.id : '';
  const { data: subscription } = useActiveSubscription();
  const householdSource = useHousehold();
  const commercial = useLedger() === 'business';
  const profile = useBusinessProfile();
  const { data: assets } = useOwnAssets();
  const [exportOpen, setExportOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  const exportCsv = async (filter: ScopeFilter) => {
    const owner = await confirmOwner('Confirm it is you to export your collection');
    if (!owner.ok) {
      if (owner.reason === 'failed') Alert.alert('Not exported', owner.message);
      return;
    }
    setIsExporting(true);
    try {
      const exported = await shareCollectionCsv(db, filter);
      if (exported === 0) Alert.alert('Nothing to export', 'No items match this choice.');
      else {
        haptics.success();
        setExportOpen(false);
        askForReviewAfterExport(db);
      }
    } catch (error) {
      Alert.alert('Could not export', errorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  const importCsv = async () => {
    setIsImporting(true);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        // Android and Drive often label a .csv as Excel, octet-stream or x-comma-separated, so any file is
        // offered and the reader decides whether it is a Regista spreadsheet.
        type: '*/*',
        // On Android the picker's own copy is outside the folder this app may read. Keep the grant and copy it ourselves.
        copyToCacheDirectory: Platform.OS !== 'android',
      });
      const file = picked.canceled ? undefined : picked.assets[0];
      if (!file) return;

      const summary = await importCollectionFromFile(db, await ensureCachedFile(file.uri, file.mimeType), ownerId);
      const lines = [
        `${summary.imported} imported`,
        summary.duplicates > 0 ? `${summary.duplicates} already in your collection` : null,
        summary.skippedForPlan > 0
          ? `${summary.skippedForPlan} not imported: the ${STARTER_ITEM_LIMIT} free items on this phone are used. Choose a plan, then import the same file again. Rows already imported are skipped.`
          : null,
        summary.problems.length > 0 ? `${summary.problems.length} rows skipped:` : null,
        ...summary.problems.slice(0, 3).map((problem) => `Row ${problem.row}: ${problem.message}`),
        summary.problems.length > 3 ? `and ${summary.problems.length - 3} more` : null,
      ].filter((line): line is string => line !== null);
      if (summary.imported > 0) haptics.success();
      const signedIn = status === 'signedIn';
      Alert.alert(
        summary.imported > 0 ? 'Import finished' : 'Nothing imported',
        lines.join('\n'),
        summary.skippedForPlan > 0
          ? [
              { text: 'Not now', style: 'cancel' },
              { text: planNeededCopy(signedIn).action, onPress: () => openPlanChooser(signedIn) },
            ]
          : undefined
      );
    } catch (error) {
      Alert.alert('Could not import', errorMessage(error));
    } finally {
      setIsImporting(false);
    }
  };

  const version = Constants.expoConfig?.version ?? '1.0.0';
  const storage = `${counts?.assets ?? 0} items · ${counts?.documents ?? 0} documents · ${formatBytes(counts?.storageBytes ?? 0)}`;
  const sharedPlan = householdSource.coveringPlan;
  const planLoading = householdSource.loading && !subscription && !sharedPlan;

  return (
    <ThemedView style={styles.screen}>
      <SettingsAccordionProvider>
        <SafeAreaView style={styles.screen} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ProfileHeader />

          <AccountSection>
            <SettingRow
              icon={{ ios: 'star.circle', android: 'workspace_premium' }}
              title={sharedPlan ? sharedPlan.title : subscription ? subscription.name : 'Choose a plan'}
              subtitle={
                sharedPlan
                  ? sharedPlan.subtitle
                  : planSubtitle(
                      subscription
                        ? purchasesAvailable()
                          ? `Active · renews ${formatShortDate(subscription.renewsAt)}`
                          : `Active · ${formatTierPrice(findTier(subscription.tierId).priceAud)} · renews ${formatShortDate(subscription.renewsAt)}`
                        : null,
                      commercial,
                      profile.trade,
                      profile.crew
                    )
              }
              onPress={planLoading ? undefined : () => router.push('/subscription')}
              loading={planLoading}
            />
            <SettingRow
              icon={{ ios: 'list.bullet.rectangle', android: 'view_list' }}
              title="Plans & features"
              subtitle="Compare Residential & Commercial tiers, seats, and privacy"
              onPress={() => router.push('/plans-features')}
            />
          </AccountSection>

          <SyncBackupSection />

          <HouseholdSection source={householdSource} />

          <CustomiseGroup />

          <SettingGroup index={4} title="Security and reminders">
            <VaultLockToggle />
            <ReminderToggle />
            <ReminderScheduleRow />
          </SettingGroup>

          <SettingGroup index={6} title="Your data">
            <SettingRow
              icon={{ ios: 'square.and.arrow.up', android: 'upload' }}
              title="Export to CSV"
              subtitle={storage}
              onPress={() => setExportOpen(true)}
            />
            <BusinessNameRow />
            <SettingRow
              icon={{ ios: 'percent', android: 'receipt_long' }}
              title="Tax summary"
              subtitle="Items you mark as deductible or claimable, by country and currency."
              onPress={() => router.push('/tax-summary')}
            />
            <SettingRow
              icon={{ ios: 'square.and.arrow.down', android: 'download' }}
              title="Import from CSV"
              subtitle="Add items from a spreadsheet."
              onPress={importCsv}
              loading={isImporting}
            />
            <SettingRow
              icon={{ ios: 'trash', android: 'delete' }}
              title="Bin"
              subtitle="Deleted items wait here before they are gone for good."
              value={counts && counts.binned > 0 ? String(counts.binned) : undefined}
              onPress={() => router.push('/bin')}
            />
          </SettingGroup>

          <SettingGroup index={7} title="Help and legal">
            {supportAvailable() ? (
              <SettingRow
                icon={{ ios: 'questionmark.circle', android: 'help' }}
                title="Contact support"
                onPress={() => router.push('/contact')}
              />
            ) : null}
            <SettingRow
              icon={{ ios: 'hand.raised', android: 'policy' }}
              title="Privacy policy"
              subtitle="What stays on your phone and what can leave it."
              onPress={() => router.push('/privacy')}
            />
            <SettingRow
              icon={{ ios: 'doc.text', android: 'description' }}
              title="Terms of use"
              subtitle="Resale figures are estimates, not a guaranteed price."
              onPress={() => router.push('/terms')}
            />
          </SettingGroup>

          <DeleteAccountSection />

          <Text style={[styles.version, { color: colors.textMuted }]}>Regista {version}</Text>
        </ScrollView>
        <CollectionExportSheet
          visible={exportOpen}
          onClose={() => setExportOpen(false)}
          assets={assets ?? []}
          exporting={isExporting}
          onExport={(filter) => void exportCsv(filter)}
        />
        </SafeAreaView>
      </SettingsAccordionProvider>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingTop: Spacing.three, paddingBottom: Spacing.six, paddingHorizontal: Spacing.three, gap: Spacing.four },
  version: { fontSize: 12, textAlign: 'center', paddingVertical: Spacing.two },
});