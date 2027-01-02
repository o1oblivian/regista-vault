import Constants from 'expo-constants';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SettingGroup, SettingRow } from '@/components/SettingRow';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency, useBusinessProfile, useLibraryCounts } from '@/db/hooks';
import { STARTER_ITEM_LIMIT, findTier, formatTierAmount } from '@/domain/subscription/tiers';
import { useAuth } from '@/features/auth/AuthContext';
import { resetWelcomeFlow } from '@/features/auth/resetWelcome';
import { HouseholdSection } from '@/features/household/HouseholdSection';
import { useHousehold } from '@/features/household/useHousehold';
import { AccountSection, DeleteAccountSection, SyncBackupSection } from '@/features/settings/AccountSection';
import { BusinessNameRow } from '@/features/settings/BusinessNameRow';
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
import { useStorePrices } from '@/features/subscription/useStorePrices';
import { planPriceLabel } from '@/services/purchases/storePricing';
import { formatShortDate } from '@/lib/dates';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { ensureCachedFile } from '@/lib/mediaStorage';
import { supportAvailable } from '@/services/contactSupport';
import { importCollectionFromFile } from '@/services/export/importService';
import { purchasesAvailable } from '@/services/purchases/purchasesService';

/**
 * Settings, in the order people reach for them: who you are, how the app looks, what it tells you, how it is
 * protected and backed up, your data, then the odds and ends.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data: counts } = useLibraryCounts();
  const { status, user } = useAuth();
  const ownerId = status === 'signedIn' && user ? user.id : '';
  const { data: subscription } = useActiveSubscription();
  const pricing = useStorePrices();
  const activeCurrency = useActiveCurrency();
  const householdSource = useHousehold();
  const commercial = useLedger() === 'business';
  const profile = useBusinessProfile();
  const [isImporting, setIsImporting] = useState(false);

  const resetWelcome = async () => {
    await resetWelcomeFlow(db, status === 'signedIn');
    router.replace('/welcome');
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
        t('settings.importedCount', { count: summary.imported }),
        summary.duplicates > 0 ? t('settings.importDuplicates', { count: summary.duplicates }) : null,
        summary.skippedForPlan > 0
          ? t('settings.importSkippedPlan', { count: summary.skippedForPlan, limit: STARTER_ITEM_LIMIT })
          : null,
        summary.problems.length > 0 ? t('settings.importProblems', { count: summary.problems.length }) : null,
        ...summary.problems
          .slice(0, 3)
          .map((problem) => t('settings.importProblemRow', { row: problem.row, message: problem.message })),
        summary.problems.length > 3 ? t('settings.importMore', { count: summary.problems.length - 3 }) : null,
      ].filter((line): line is string => line !== null);
      if (summary.imported > 0) haptics.success();
      const signedIn = status === 'signedIn';
      Alert.alert(
        summary.imported > 0 ? t('settings.importFinished') : t('settings.nothingImported'),
        lines.join('\n'),
        summary.skippedForPlan > 0
          ? [
              { text: t('common.notNow'), style: 'cancel' },
              { text: planNeededCopy(signedIn).action, onPress: () => openPlanChooser(signedIn) },
            ]
          : undefined
      );
    } catch (error) {
      Alert.alert(t('settings.couldNotImport'), errorMessage(error));
    } finally {
      setIsImporting(false);
    }
  };

  const version = Constants.expoConfig?.version ?? '1.0.0';
  const itemCount = counts?.assets ?? 0;
  const exportSummary = t('settings.exportSummary', {
    count: itemCount,
    items: t(itemCount === 1 ? 'common.item' : 'common.items'),
  });
  const sharedPlan = householdSource.coveringPlan;
  const planLoading = householdSource.loading && !subscription && !sharedPlan;
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const activeTier = subscription ? findTier(subscription.tierId) : null;
  const livePrice = activeTier
    ? planPriceLabel(
        activeTier,
        pricing.forTier(activeTier.id).storePrice,
        formatTierAmount,
        activeCurrency
      )
    : '';

  return (
    <ThemedView style={styles.screen}>
      <SettingsAccordionProvider>
        <SafeAreaView style={styles.screen} edges={['top']}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <ProfileHeader />

          <AccountSection>
            <SettingRow
              icon={{ ios: 'star.circle', android: 'workspace_premium' }}
              title={sharedPlan ? sharedPlan.title : subscription ? subscription.name : t('settings.choosePlan')}
              subtitle={
                sharedPlan
                  ? sharedPlan.subtitle
                  : planSubtitle(
                      subscription
                        ? purchasesAvailable()
                          ? t('settings.activeRenews', { date: formatShortDate(subscription.renewsAt) })
                          : t('settings.activeRenewsPrice', {
                              price: livePrice,
                              date: formatShortDate(subscription.renewsAt),
                            })
                        : null,
                      commercial,
                      profile.trade,
                      profile.crew,
                      translate
                    )
              }
              onPress={planLoading ? undefined : () => router.push('/subscription')}
              loading={planLoading}
            />
            <SettingRow
              icon={{ ios: 'list.bullet.rectangle', android: 'view_list' }}
              title={t('settings.plansFeatures')}
              subtitle={t('settings.plansFeaturesSub')}
              onPress={() => router.push('/plans-features')}
            />
          </AccountSection>

          <SyncBackupSection />

          <HouseholdSection source={householdSource} />

          <CustomiseGroup />

          <SettingGroup index={4} title={t('settings.security')}>
            <VaultLockToggle />
            <ReminderToggle />
            <ReminderScheduleRow />
          </SettingGroup>

          <SettingGroup index={6} title={t('settings.yourData')}>
            <SettingRow
              icon={{ ios: 'square.and.arrow.up', android: 'upload' }}
              title={t('settings.exportTitle')}
              subtitle={exportSummary}
              onPress={() => router.push('/tax-summary')}
            />
            <BusinessNameRow />
            <SettingRow
              icon={{ ios: 'square.and.arrow.down', android: 'download' }}
              title={t('settings.importTitle')}
              subtitle={t('settings.importSub')}
              onPress={importCsv}
              loading={isImporting}
            />
            <SettingRow
              icon={{ ios: 'trash', android: 'delete' }}
              title={t('settings.bin')}
              subtitle={t('settings.binSub')}
              value={counts && counts.binned > 0 ? String(counts.binned) : undefined}
              onPress={() => router.push('/bin')}
            />
          </SettingGroup>

          <SettingGroup index={7} title={t('settings.helpLegal')}>
            {supportAvailable() ? (
              <SettingRow
                icon={{ ios: 'questionmark.circle', android: 'help' }}
                title={t('settings.contactSupport')}
                subtitle={t('settings.supportSub')}
                onPress={() => router.push('/contact')}
              />
            ) : null}
            <SettingRow
              icon={{ ios: 'hand.raised', android: 'policy' }}
              title={t('settings.privacyPolicy')}
              subtitle={t('settings.privacySub')}
              onPress={() => router.push('/privacy')}
            />
            <SettingRow
              icon={{ ios: 'doc.text', android: 'description' }}
              title={t('settings.termsOfUse')}
              subtitle={t('settings.termsSub')}
              onPress={() => router.push('/terms')}
            />
            {__DEV__ ? (
              <>
                <SettingRow
                  icon={{ ios: 'arrow.counterclockwise', android: 'restart_alt' }}
                  title="Reset Welcome / Onboarding"
                  subtitle="Clear local guest setup and reopen /welcome"
                  onPress={() => void resetWelcome()}
                />
                <SettingRow
                  icon={{ ios: 'clock', android: 'schedule' }}
                  title={t('settings.devTools')}
                  subtitle={t('settings.devToolsSub')}
                  onPress={() => router.push('/analytics-check')}
                />
              </>
            ) : null}
          </SettingGroup>

          <DeleteAccountSection />

          <Text style={[styles.version, { color: colors.textMuted }]}>Regista {version}</Text>
        </ScrollView>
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