import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ListToolbar, type ViewMode } from '@/components/ListToolbar';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedView } from '@/components/ThemedView';
import { Control, Spacing, useTheme } from '@/core/theme';
import { useSQLiteContext } from 'expo-sqlite';
import { useAssets, useAssetsView, useDocuments, useVaultLockRequired } from '@/db/hooks';
import { setAssetsView } from '@/db/repositories/preferences';
import { CategoryPill } from '@/features/assets/components/CategoryPill';
import { documentStatusLine } from '@/features/records/documentFiling';
import { DocumentRow } from '@/features/vault/components/DocumentRow';
import { DocumentTile } from '@/features/vault/components/DocumentTile';
import { VaultLockOverlay } from '@/features/vault/components/VaultLockOverlay';
import { VaultSearchField } from '@/features/vault/components/VaultSearchField';
import { DOCUMENT_FILTERS, type DocumentFilterId } from '@/features/vault/documentKinds';
import { openDocument } from '@/features/vault/openDocument';
import { useVaultGate } from '@/features/vault/useVaultGate';
import { filterDocuments } from '@/features/vault/vaultSearch';
import type { VaultDocument } from '@/types/asset';

const NO_DOCUMENTS: VaultDocument[] = [];
const STAGGER_ROWS = 8;

const TILE_GAP = 12;

function countByKind(documents: readonly VaultDocument[]): Record<DocumentFilterId, number> {
  const counts: Record<DocumentFilterId, number> = {
    all: documents.length,
    receipt: 0,
    warranty: 0,
    manual: 0,
    insurance: 0,
    other: 0,
  };
  for (const document of documents) counts[document.kind] += 1;
  return counts;
}

/**
 * Vault: every receipt, warranty card, manual and insurance document stored on this device, behind a
 * Face ID or fingerprint lock (the lock can be turned off in Settings). This lock is its own: it never opens Luxury, and
 * papers that belong to a Luxury item appear only while Luxury is unlocked too.
 */
export default function VaultScreen() {
  const colors = useTheme();
  const { t } = useTranslation();
  const db = useSQLiteContext();
  const { data, error, isLoading } = useDocuments();
  const { data: assets } = useAssets();
  const { data: lockRequired, isLoading: isLoadingLock } = useVaultLockRequired();
  const gate = useVaultGate('documents', lockRequired ?? true);
  const { data: savedView } = useAssetsView();
  const [chosenView, setChosenView] = useState<ViewMode | null>(null);
  const viewMode = chosenView ?? savedView ?? 'list';
  const [filter, setFilter] = useState<DocumentFilterId>('all');
  const [query, setQuery] = useState('');
  const { width: windowWidth } = useWindowDimensions();

  const documents = data ?? NO_DOCUMENTS;
  const isTiles = viewMode === 'tiles';
  const tileWidth = (windowWidth - Spacing.three * 2 - TILE_GAP) / 2;
  const counts = countByKind(documents);
  // A kind that has emptied out stops filtering instead of leaving a blank list.
  const activeFilter = counts[filter] > 0 ? filter : 'all';
  // Only kinds that hold something are offered, so the row never lists an empty shelf.
  const offered = DOCUMENT_FILTERS.filter((option) => option.id === 'all' || counts[option.id] > 0);
  const assetsById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const byKind = activeFilter === 'all' ? documents : documents.filter((document) => document.kind === activeFilter);
  const visible = filterDocuments(byKind, assetsById, query);
  const searching = query.trim() !== '';
  const countLabel = t('vault.documentCount', {
    count: visible.length,
    kind: t(visible.length === 1 ? 'vault.documentOne' : 'vault.documentMany'),
  });
  // A saved file is named by what it is, and by its folder when the item has one.
  const tagFor = (document: VaultDocument) =>
    documentStatusLine(document, document.assetId ? assetsById.get(document.assetId) : undefined);

  const header = (
    <View style={styles.header}>
      <ScreenHeader title={t('vault.title')} subtitle={t('vault.subtitle')} />
      {offered.length > 1 ? (
        <View style={styles.pills}>
          {offered.map((option) => (
            <CategoryPill
              key={option.id}
              fill
              label={t(`vault.filter${option.id.charAt(0).toUpperCase()}${option.id.slice(1)}`)}
              isSelected={activeFilter === option.id}
              onPress={() => setFilter(option.id)}
            />
          ))}
        </View>
      ) : null}
      {documents.length > 0 ? <VaultSearchField query={query} onChange={setQuery} /> : null}
      <ListToolbar
        filterLabel={countLabel}
        viewMode={viewMode}
        onChangeViewMode={(mode) => {
          setChosenView(mode);
          void setAssetsView(db, mode).catch(() => undefined);
        }}
      />
    </View>
  );

  const emptyState = error ? (
    <StudioEmptyState title={t('vault.couldNotLoadDocuments')} hint={error.message} />
  ) : documents.length === 0 ? (
    <StudioEmptyState title={t('vault.emptyTitle')} hint={t('vault.emptyHint')} />
  ) : searching ? (
    <StudioEmptyState title={t('vault.noMatchTitle')} hint={t('vault.noMatchHint')} />
  ) : (
    <StudioEmptyState title={t('vault.nothingHereTitle')} hint={t('vault.nothingHereHint')} />
  );

  return (
    <ThemedView style={styles.screen}>
      <SafeAreaView style={styles.screen} edges={['top']}>
        {isLoadingLock ? (
          <ActivityIndicator style={styles.screen} color={colors.accent} />
        ) : gate.isLocked ? (
          <>
            <View style={styles.header}>
              <ScreenHeader title={t('vault.title')} subtitle={t('vault.locked')} />
            </View>
            <VaultLockOverlay
              isAuthenticating={gate.isAuthenticating}
              isGranted={gate.isGranted}
              message={gate.message}
              onUnlock={gate.unlock}
            />
          </>
        ) : isLoading ? (
          <ActivityIndicator style={styles.screen} color={colors.accent} />
        ) : (
          <Animated.View entering={FadeIn.duration(350)} style={styles.screen}>
            <FlatList
              // The column count cannot change on a live list, so each view mode gets its own.
              key={viewMode}
              numColumns={isTiles ? 2 : 1}
              columnWrapperStyle={isTiles ? styles.tileRow : undefined}
              data={visible}
              keyExtractor={(document) => document.id}
              renderItem={({ item, index }) =>
                isTiles ? (
                  <DocumentTile document={item} width={tileWidth} onOpen={openDocument} filingTag={tagFor(item)} />
                ) : (
                  // The first rows settle in one after another, like papers being laid out on a desk.
                  <Animated.View
                    entering={index < STAGGER_ROWS ? FadeInDown.delay(index * 60).duration(420) : undefined}
                    style={styles.rowWrapper}>
                    <DocumentRow document={item} onOpen={openDocument} filingTag={tagFor(item)} />
                  </Animated.View>
                )
              }
              ListHeaderComponent={header}
              ListEmptyComponent={emptyState}
              contentContainerStyle={styles.content}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
            />
          </Animated.View>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { gap: Spacing.three, paddingTop: Spacing.three, paddingBottom: Spacing.three },
  pills: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap, paddingHorizontal: Control.pad },
  content: { paddingBottom: Spacing.six + Spacing.four },
  rowWrapper: { paddingHorizontal: Spacing.three, paddingBottom: Spacing.two + 2 },
  tileRow: { paddingHorizontal: Spacing.three, gap: TILE_GAP, paddingBottom: Spacing.three },
});
