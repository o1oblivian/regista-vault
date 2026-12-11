import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { ThemedView } from '@/components/themed-view';
import { Spacing, useTheme } from '@/core/theme';
import { useActiveSubscription, useBusinessProfile, useLedger, useLibraryCounts } from '@/db/hooks';
import { getSchemaVersion } from '@/db/query';
import { addDemoCollection, removeDemoCollection } from '@/db/demoSeed';
import { addSampleCollection } from '@/db/seed';
import { useAuth } from '@/features/auth/AuthContext';
import { CustomiseGroup } from '@/features/settings/CustomiseGroup';
import { ProfileHeader } from '@/features/settings/ProfileHeader';
import { HouseholdSection } from '@/features/household/HouseholdSection';
import { useHousehold } from '@/features/household/useHousehold';
import { AccountSection, DeleteAccountSection, SyncBackupSection } from '@/features/settings/AccountSection';
import { planSubtitle } from '@/features/settings/planSummary';
import { ReminderScheduleRow } from '@/features/settings/ReminderScheduleRow';
import { ReminderToggle } from '@/features/settings/ReminderToggle';
import { VaultLockToggle } from '@/features/settings/VaultLockToggle';
import { formatShortDate } from '@/lib/dates';
import { formatBytes } from '@/lib/format';
import { haptics } from '@/lib/haptics';
import { confirmOwner } from '@/services/biometricService';
import { supportAvailable } from '@/services/contactSupport';
import { shareCollectionCsv } from '@/services/exportService';
import { importCollectionFromFile } from '@/services/importService';
import { purchasesAvailable } from '@/services/purchases/purchasesService';
import { findTier, formatTierPrice } from '@/services/subscriptionService';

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
  const [schemaVersion, setSchemaVersion] = useState<number | null>(null);
  const [isLoadingSamples, setIsLoadingSamples] = useState(false);
  const [isLoadingDemo, setIsLoadingDemo] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [showDeveloper, setShowDeveloper] = useState(false);
  const [versionTaps, setVersionTaps] = useState(0);

  useEffect(() => {
    let active = true;
    getSchemaVersion(db).then(
      (version) => active && setSchemaVersion(version),
      () => undefined
    );
    return () => {
      active = false;
    };
  }, [db]);

  const loadSamples = async () => {
    setIsLoadingSamples(true);
    try {
      const added = await addSampleCollection(db);
      Alert.alert(
        added > 0 ? 'Sample collection added' : 'Already loaded',
        added > 0
          ? `${added} showcase ${added === 1 ? 'item was' : 'items were'} added with service history and documents.`
          : 'Every sample item is already in your library.'
      );
    } catch (error) {
      Alert.alert('Could not load samples', error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoadingSamples(false);
    }
  };

  const loadDemo = async () => {
    setIsLoadingDemo(true);
    try {
      // Start clean: stale demo rows from an older version would otherwise keep their old categories and prices.
      await removeDemoCollection(db);
      const { items, documents } = await addDemoCollection(db);
      Alert.alert(
        items > 0 ? 'Demo documents added' : 'Already loaded',
        items > 0
          ? `${items} demo items and ${documents} documents were added across every category.`
          : 'The demo collection is already in your library.'
      );
    } catch (error) {
      Alert.alert('Could not load demo data', error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoadingDemo(false);
    }
  };

  const clearDemo = () => {
    Alert.alert('Remove demo data?', 'Only the demo items and their documents are removed. Your own items stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setIsLoadingDemo(true);
          removeDemoCollection(db)
            .then((count) => Alert.alert('Demo data removed', `${count} demo items were removed.`))
            .catch((error: unknown) =>
              Alert.alert('Could not remove demo data', error instanceof Error ? error.message : String(error))
            )
            .finally(() => setIsLoadingDemo(false));
        },
      },
    ]);
  };

  const exportCsv = async () => {
    const owner = await confirmOwner('Confirm it is you to export your collection');
    if (!owner.ok) {
      if (owner.reason === 'failed') Alert.alert('Not exported', owner.message);
      return;
    }
    setIsExporting(true);
    try {
      const exported = await shareCollectionCsv(db);
      if (exported === 0) Alert.alert('Nothing to export', 'Add an item to your collection first.');
      else haptics.success();
    } catch (error) {
      Alert.alert('Could not export', error instanceof Error ? error.message : String(error));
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
        copyToCacheDirectory: true,
      });
      const file = picked.canceled ? undefined : picked.assets[0];
      if (!file) return;

      const summary = await importCollectionFromFile(db, file.uri, ownerId);
      const lines = [
        `${summary.imported} imported`,
        summary.duplicates > 0 ? `${summary.duplicates} already in your collection` : null,
        summary.problems.length > 0 ? `${summary.problems.length} rows skipped:` : null,
        ...summary.problems.slice(0, 3).map((problem) => `Row ${problem.row}: ${problem.message}`),
        summary.problems.length > 3 ? `and ${summary.problems.length - 3} more` : null,
      ].filter((line): line is string => line !== null);
      if (summary.imported > 0) haptics.success();
      Alert.alert(summary.imported > 0 ? 'Import finished' : 'Nothing imported', lines.join('\n'));
    } catch (error) {
      Alert.alert('Could not import', error instanceof Error ? error.message : String(error));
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

          <HouseholdSection source={householdSource} />

          <CustomiseGroup />

          <SettingGroup index={4} title="Security and reminders">
            <VaultLockToggle />
            <ReminderToggle />
            <ReminderScheduleRow />
          </SettingGroup>

          <SyncBackupSection />

          <SettingGroup index={6} title="Your data">
            <SettingRow
              icon={{ ios: 'square.and.arrow.up', android: 'upload' }}
              title="Export to CSV"
              subtitle={storage}
              onPress={exportCsv}
              loading={isExporting}
            />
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

          {/* Test tools. Developer builds only, and out of sight until the version line is tapped five times. */}
          {__DEV__ && showDeveloper ? (
            <SettingGroup title="Developer">
              <SettingRow title="Database schema" value={schemaVersion !== null ? `v${schemaVersion}` : undefined} />
              <SettingRow title="Load sample collection" onPress={loadSamples} loading={isLoadingSamples} />
              <SettingRow title="Load demo documents (all categories)" onPress={loadDemo} loading={isLoadingDemo} />
              <SettingRow title="Remove demo data" onPress={clearDemo} />
              <SettingRow title="Hide developer tools" onPress={() => setShowDeveloper(false)} />
            </SettingGroup>
          ) : null}

          <Pressable
            accessible={false}
            onPress={() => {
              if (!__DEV__) return;
              const taps = versionTaps + 1;
              setVersionTaps(taps >= 5 ? 0 : taps);
              if (taps >= 5) setShowDeveloper(true);
            }}>
            <Text style={[styles.version, { color: colors.textMuted }]}>Regista {version}</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingTop: Spacing.three, paddingBottom: Spacing.six, paddingHorizontal: Spacing.three, gap: Spacing.four },
  version: { fontSize: 12, textAlign: 'center', paddingVertical: Spacing.two },
});