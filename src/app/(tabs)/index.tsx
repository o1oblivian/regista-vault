import { useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandBar } from '@/components/BrandBar';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/core/theme';
import { useAssets, useDocuments } from '@/db/hooks';
import { AllAssetsView } from '@/features/assets/views/AllAssetsView';
import { WorkRecordsView } from '@/features/records/WorkRecordsView';
import { LuxuryVaultView } from '@/features/vault/LuxuryVaultView';
import type { Asset, VaultDocument } from '@/types/asset';

type RegisterTab = 'all' | 'work' | 'luxury' | 'school';

const TABS: readonly { id: RegisterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'work', label: 'Work' },
  { id: 'luxury', label: 'Luxury' },
];

const SCHOOL_TAB = { id: 'school', label: 'School' } as const;
const NO_ASSETS: Asset[] = [];
const NO_DOCUMENTS: VaultDocument[] = [];

/**
 * The register, in three views. All Assets is the whole portfolio filtered by product category; Work Records
 * is the business items with their receipts and records pack; Luxury & Vault is the high-value pieces behind
 * a biometric lock. A view that is not showing is not mounted, so the vault locks again as soon as you leave it.
 */
export default function AssetsScreen() {
  const colors = useTheme();
  const [tab, setTab] = useState<RegisterTab>('all');
  const { data, error, isLoading } = useAssets();
  const { data: documentData } = useDocuments();

  const assets = data ?? NO_ASSETS;
  const documents = documentData ?? NO_DOCUMENTS;
  // The School tab only appears once something is filed as School / Kids.
  const schoolAssets = assets.filter((asset) => asset.recordClass === 'school');
  const tabs = schoolAssets.length > 0 ? [...TABS, SCHOOL_TAB] : TABS;
  const activeTab = tabs.some((option) => option.id === tab) ? tab : 'all';

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        <BrandBar />
        <SegmentedTabs options={tabs} value={activeTab} onChange={setTab} />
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
