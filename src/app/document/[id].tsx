import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { useDocument, useDocuments, useVaultEditingId } from '@/db/hooks';
import { BIN_RETENTION_DAYS } from '@/db/repositories/bin';
import { deleteDocument } from '@/db/repositories/documentBin';
import { shareDocument } from '@/features/media/documents';
import { printDocument } from '@/features/media/printDocument';
import { DocumentLightbox } from '@/features/vault/components/DocumentLightbox';
import { VaultItemGate } from '@/features/vault/components/VaultItemGate';
import { swipeLane } from '@/features/vault/documentLane';
import { errorMessage } from '@/lib/errorMessage';
import type { VaultDocument } from '@/types/asset';

/** Studio Lightbox: opens a vault document full screen. Sharing, printing and deleting are explicit actions. */
function DocumentLightboxScreen() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: documents, isLoading: listLoading } = useDocuments();
  const { data: single, isLoading: singleLoading } = useDocument(id);
  const document = documents?.find((item) => item.id === id) ?? single ?? null;
  const editingId = useVaultEditingId();
  const canDelete = !document?.isVaultItem || document.assetId === editingId;
  const waiting = document == null && (listLoading || singleLoading);
  const lane = document ? swipeLane(documents ?? [document], document) : [];

  // Closes itself if the document disappears (deleted here or from elsewhere).
  useEffect(() => {
    if (!waiting && document == null) router.back();
  }, [waiting, document]);

  const confirmDelete = (target: VaultDocument) => {
    Alert.alert('Delete document?', `"${target.title}" moves to the bin. You can restore it within ${BIN_RETENTION_DAYS} days.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteDocument(db, target.id).then(
            () => router.back(),
            (error: unknown) =>
              Alert.alert('Could not delete', errorMessage(error))
          );
        },
      },
    ]);
  };

  if (!document) {
    return (
      <View style={[styles.center, { backgroundColor: colors.darkroom }]}>
        <StatusBar style="light" />
        {waiting ? (
          <ActivityIndicator color={colors.onMedia} />
        ) : (
          <>
            <Text style={[styles.message, { color: colors.onMedia }]}>This document no longer exists.</Text>
            <PrimaryButton label="Close" onPress={router.back} />
          </>
        )}
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <DocumentLightbox
        document={document}
        lane={lane}
        onSelect={(next) => {
          if (next.id !== id) router.setParams({ id: next.id });
        }}
        onClose={router.back}
        onShare={() => void shareDocument(document.fileUri, document.mimeType)}
        onPrint={() => void printDocument(document.fileUri, document.mimeType)}
        onDelete={canDelete ? () => confirmDelete(document) : undefined}
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  message: { fontSize: 15 },
});

/** A Vault item asks for the unlock before any of the screen is built. */
export default function GatedDocumentLightboxScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VaultItemGate subject="document" id={id}>
      <DocumentLightboxScreen />
    </VaultItemGate>
  );
}
