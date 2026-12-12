import { useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandBar } from '@/components/BrandBar';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { ThemedView } from '@/components/themed-view';
import { useGilt, useTheme } from '@/core/theme';
import { useAssets, useDocuments, useLedger } from '@/db/hooks';
import { registerTabs } from '@/features/assets/logic/registerTabs';
import { AllAssetsView } from '@/features/assets/views/AllAssetsView';
import { RecallAlertBanner } from '@/features/recalls/RecallAlertBanner';
import { useRecallWatch } from '@/features/recalls/useRecallWatch';
import { WorkRecordsView } from '@/features/records/WorkRecordsView';
import { LuxuryVaultView } from '@/features/vault/LuxuryVaultView';
import type { Asset, VaultDocument } from '@/types/asset';

type RegisterTab = 'all' | 'work' | 'luxury' | 'school';

const NO_ASSETS: Asset[] = [];
const NO_DOCUMENTS: VaultDocument[] = [];

/**
 * The register. All is the whole portfolio. Work is every item filed as Work (and is always there on a Commercial
 * plan). Luxury is the high-value pieces. School appears once something is filed as School / Kids. The item's name
 * does not choose a tab. Leaving Luxury unmounts it; the unlock still lasts until the app is closed.
 */
export default function AssetsScreen() {
  const colors = useTheme();
  const gilt = useGilt();
  const [tab, setTab] = useState<RegisterTab>('all');
  const { data, error, isLoading } = useAssets();
  const { data: documentData } = useDocuments();

  const assets = data ?? NO_ASSETS;
  const documents = documentData ?? NO_DOCUMENTS;
  const recalls = useRecallWatch(assets, false);
  const commercial = useLedger() === 'business';
  const schoolAssets = assets.filter((asset) => asset.recordClass === 'school');
  const tabs = registerTabs({
    commercial,
    workCount: assets.filter((asset) => asset.recordClass === 'work').length,
    schoolCount: schoolAssets.length,
  });
  const activeTab = tabs.some((option) => option.id === tab) ? tab : 'all';

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <BrandBar />
        {/* Luxury is the one tab that wears the crest's gold when chosen. */}
        <SegmentedTabs
          options={tabs.map((option) => (option.id === 'luxury' ? { ...option, tint: gilt } : option))}
          value={activeTab}
          onChange={setTab}
        />
        {/* Hidden on the Luxury tab, which keeps a vaulted item's name private until it is unlocked. */}
        {activeTab === 'luxury' ? null : (
          <RecallAlertBanner alerts={recalls.alerts} scope="list" onAcknowledge={() => void recalls.acknowledge(recalls.alerts)} />
        )}
        {isLoading ? (
          <ActivityIndicator style={styles.loader} color={colors.accent} />
        ) : activeTab === 'all' ? (
          <AllAssetsView assets={assets} documents={documents} error={error ?? null} />
        ) : activeTab === 'school' ? (
          <AllAssetsView key="school" assets={schoolAssets} documents={documents} error={error ?? null} />
        ) : activeTab === 'work' ? (
          <WorkRecordsView assets={assets} documents={documents} />
        ) : (
          <LuxuryVaultView assets={assets} documents={documents} />
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loader: { flex: 1 },
});
