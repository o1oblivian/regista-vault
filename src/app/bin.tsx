import { Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo } from 'react';
import { ActivityIndicator, Alert, SectionList, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { StudioEmptyState } from '@/components/StudioEmptyState';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { useBinnedAssets, useBinnedDocuments } from '@/db/hooks';
import { BIN_RETENTION_DAYS, restoreFromBin } from '@/db/repositories/bin';
import { deleteBinnedAssetForever, deleteBinnedDocumentForever, emptyBin } from '@/db/repositories/binPurge';
import { restoreDocument } from '@/db/repositories/documentBin';
import { isVaultItem } from '@/domain/vault/vaultPrivacy';
import { BinnedAssetRow, BinnedDocumentRow } from '@/features/bin/BinRow';
import { useAddGate } from '@/features/subscription/useAddGate';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { BinnedAsset, BinnedDocument } from '@/types/asset';

function showError(title: string, error: unknown): void {
  Alert.alert(title, errorMessage(error));
}

type BinEntry = { kind: 'asset'; asset: BinnedAsset } | { kind: 'document'; document: BinnedDocument };

/** Deleted items and documents wait here for 30 days. Restore brings them back; delete forever cannot be undone. */
export default function BinScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { data: assets, isLoading: assetsLoading } = useBinnedAssets();
  const { data: documents, isLoading: documentsLoading } = useBinnedDocuments();

  const sections = useMemo(() => {
    const result: { title: string; data: BinEntry[] }[] = [];
    if (assets?.length) result.push({ title: 'Items', data: assets.map((asset) => ({ kind: 'asset', asset })) });
    if (documents?.length) {
      result.push({ title: 'Documents', data: documents.map((document) => ({ kind: 'document', document })) });
    }
    return result;
  }, [assets, documents]);
  // Luxury items stay in the bin when it is emptied, so they are not in the number the owner confirms.
  const count = (assets ?? []).filter((asset) => !isVaultItem(asset)).length + (documents ?? []).filter((document) => !document.isVaultItem).length;

  const { gate, askForPlan } = useAddGate();

  const restoreAsset = useCallback(
    (asset: BinnedAsset) => {
      // A restored item is a saved item again, so with the free items used it needs a plan, like any other save.
      // Deleting one to make room, then restoring the old one, would otherwise be a way past the limit.
      if (gate === 'needed') {
        askForPlan('restore');
        return;
      }
      restoreFromBin(db, asset.id).then(
        () => haptics.success(),
        (error: unknown) => showError('Could not restore', error)
      );
    },
    [db, gate, askForPlan]
  );

  const restoreDoc = useCallback(
    (document: BinnedDocument) => {
      restoreDocument(db, document.id).then(
        () => haptics.success(),
        (error: unknown) => showError('Could not restore', error)
      );
    },
    [db]
  );

  const deleteAssetForever = useCallback(
    (asset: BinnedAsset) => {
      Alert.alert(
        `Delete ${asset.name} forever?`,
        'Its photos, receipt, warranty card and service history are removed from this device. This cannot be undone.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete forever',
            style: 'destructive',
            onPress: () => {
              deleteBinnedAssetForever(db, asset.id).then(
                () => haptics.thud(),
                (error: unknown) => showError('Could not delete', error)
              );
            },
          },
        ]
      );
    },
    [db]
  );

  const deleteDocForever = useCallback(
    (document: BinnedDocument) => {
      Alert.alert(`Delete "${document.title}" forever?`, 'The file is removed from this device. This cannot be undone.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: () => {
            deleteBinnedDocumentForever(db, document.id).then(
              () => haptics.thud(),
              (error: unknown) => showError('Could not delete', error)
            );
          },
        },
      ]);
    },
    [db]
  );

  const confirmEmpty = useCallback(() => {
    Alert.alert(
      'Empty the bin?',
      `Everything in the bin (${count} ${count === 1 ? 'thing' : 'things'}) will be removed from this device. This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Empty bin',
          style: 'destructive',
          onPress: () => {
            emptyBin(db).then(
              () => haptics.thud(),
              (error: unknown) => showError('Could not empty the bin', error)
            );
          },
        },
      ]
    );
  }, [count, db]);

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight:
            count > 0 ? () => <HeaderTextButton label="Empty" destructive compact onPress={confirmEmpty} /> : undefined,
        }}
      />
      {assetsLoading || documentsLoading ? (
        <ActivityIndicator style={styles.screen} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(entry) => (entry.kind === 'asset' ? entry.asset.id : entry.document.id)}
          contentContainerStyle={[styles.content, { paddingBottom: Spacing.six + insets.bottom }]}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={
            sections.length > 0 ? (
              <Text style={[styles.note, { color: colors.textSecondary }]}>
                Deleted for good after {BIN_RETENTION_DAYS} days.
              </Text>
            ) : undefined
          }
          renderSectionHeader={({ section }) => (
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{section.title}</Text>
          )}
          renderItem={({ item }) =>
            item.kind === 'asset' ? (
              <BinnedAssetRow asset={item.asset} onRestore={restoreAsset} onDeleteForever={deleteAssetForever} />
            ) : (
              <BinnedDocumentRow document={item.document} onRestore={restoreDoc} onDeleteForever={deleteDocForever} />
            )
          }
          ListEmptyComponent={
            <StudioEmptyState
              title="The bin is empty"
              hint={`Items and documents you delete wait here for ${BIN_RETENTION_DAYS} days, so a mistake is never final.`}
            />
          }
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, flexGrow: 1 },
  note: { ...Typography.serif, fontSize: 15, marginBottom: Spacing.two },
  sectionTitle: { ...Typography.micro, marginTop: Spacing.three, marginBottom: Spacing.one },
});
