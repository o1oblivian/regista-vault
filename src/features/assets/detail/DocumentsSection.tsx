import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { memo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { useRipple } from '@/components/useRipple';
import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetDocuments, useCanEditItem } from '@/db/hooks';
import { deleteDocument } from '@/db/repositories/documentBin';
import { createDocument } from '@/db/repositories/documents';
import { acquireImage } from '@/features/media/acquireImage';
import { previewKind } from '@/features/media/documentPreview';
import { isImageDocument, shareDocument } from '@/features/media/documents';
import { printDocument } from '@/features/media/printDocument';
import { documentStatusLine } from '@/features/records/documentFiling';
import { DocumentLightbox } from '@/features/vault/components/DocumentLightbox';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { isLooseReceipt, looseReceipt } from '@/features/vault/looseReceipt';
import { openDocument } from '@/features/vault/openDocument';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { Asset, VaultDocument } from '@/types/asset';

import { Section } from './Section';
import { useProofActions } from './useProofActions';

const NO_DOCUMENTS: VaultDocument[] = [];
const THUMB_WIDTH = 78;

const Thumb = memo(function Thumb({
  document,
  asset,
  onPress,
}: {
  document: VaultDocument;
  asset: Asset;
  onPress: () => void;
}) {
  const colors = useTheme();
  const isImage = isImageDocument(document.fileUri, document.mimeType);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${document.title}`}
      onPress={onPress}
      style={({ pressed }) => [styles.thumb, { opacity: pressed ? 0.75 : 1 }]}>
      <View style={[styles.preview, { backgroundColor: colors.backgroundSelected }]}>
        {isImage ? (
          <AssetPhoto uri={document.fileUri} style={StyleSheet.absoluteFill} />
        ) : (
          <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.textSecondary} size={28} />
        )}
      </View>
      <Text style={[styles.kind, { color: colors.textSecondary }]} numberOfLines={2}>
        {documentStatusLine(document, asset)}
      </Text>
    </Pressable>
  );
});

/**
 * Everything filed for this item. One Add menu files a receipt, a warranty card, or a manual/PDF.
 * Item photos stay on Edit.
 */
export function DocumentsSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const ripple = useRipple();
  const canEdit = useCanEditItem(asset);
  const { data } = useAssetDocuments(asset.id);
  const documents = data ?? NO_DOCUMENTS;
  const withFiles = documents.filter((document) => document.fileUri.trim() !== '');
  const receiptOnFile = looseReceipt(asset, withFiles);
  const filed = receiptOnFile ? [receiptOnFile, ...withFiles] : withFiles;
  const unfiled = documents.filter((document) => {
    if (document.fileUri.trim() !== '') return false;
    return !(document.kind === 'receipt' && (asset.receiptUrl?.trim() ?? '') !== '');
  });
  const { scanReceipt } = useProofActions(asset);
  const [isAdding, setIsAdding] = useState(false);
  const [loose, setLoose] = useState<VaultDocument | null>(null);

  const choose = (run: () => void | Promise<unknown>) => () => {
    setIsAdding(false);
    void run();
  };

  const saveWarranty = async () => {
    const image = await acquireImage('Warranty card', { quality: 0.9 });
    if (!image) return;
    try {
      await createDocument(db, {
        assetId: asset.id,
        kind: 'warranty',
        title: `${asset.name} warranty card`,
        fileUri: image.uri,
        mimeType: image.mimeType,
        sizeBytes: image.sizeBytes,
      });
      for (const document of documents.filter((item) => item.kind === 'warranty')) {
        await deleteDocument(db, document.id);
      }
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save the warranty card', errorMessage(error));
    }
  };

  const hasWarranty = documents.some((document) => document.kind === 'warranty' && document.fileUri.trim() !== '');
  const options = [
    { label: asset.receiptUrl ? 'Replace receipt' : 'Receipt', run: scanReceipt },
    { label: hasWarranty ? 'Replace warranty card' : 'Warranty card', run: saveWarranty },
    {
      label: 'Manual or PDF',
      run: () => router.push({ pathname: '/document/new', params: { assetId: asset.id, kind: 'manual' } }),
    },
  ];

  return (
    <Section title="Documents" action={canEdit ? { label: isAdding ? 'Cancel' : 'Add', onPress: () => setIsAdding((open) => !open) } : undefined}>
      {isAdding && canEdit ? (
        <View style={styles.options}>
          {options.map((option) => (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              android_ripple={ripple}
              onPress={choose(option.run)}
              style={({ pressed }) => [styles.option, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
              <Text numberOfLines={2} style={[styles.optionLabel, { color: colors.text }]}>
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {unfiled.map((document) => (
        <Pressable
          key={document.id}
          accessibilityRole="button"
          accessibilityLabel={`${DOCUMENT_KIND_LABELS[document.kind]}. ${canEdit ? 'Add the file.' : 'No file.'}`}
          disabled={!canEdit}
          android_ripple={ripple}
          onPress={choose(document.kind === 'warranty' ? saveWarranty : document.kind === 'receipt' ? scanReceipt : options[2].run)}
          style={styles.missing}>
          <Text style={[styles.missingLabel, { color: colors.textSecondary }]}>
            {`${DOCUMENT_KIND_LABELS[document.kind]} · No file`}
          </Text>
        </Pressable>
      ))}

      {filed.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {filed.map((document) => (
            <Thumb
              key={document.id}
              document={document}
              asset={asset}
              onPress={() => {
                if (previewKind(document.fileUri, document.mimeType) === 'missing') return;
                if (isLooseReceipt(document)) setLoose(document);
                else openDocument(document);
              }}
            />
          ))}
        </ScrollView>
      ) : null}
      {loose ? (
        <Modal visible animationType="fade" onRequestClose={() => setLoose(null)}>
          <DocumentLightbox
            document={loose}
            onClose={() => setLoose(null)}
            onShare={() => void shareDocument(loose.fileUri, loose.mimeType)}
            onPrint={() => void printDocument(loose.fileUri, loose.mimeType)}
            onDelete={
              canEdit
                ? () => {
                    setLoose(null);
                    Alert.alert('Replace this receipt from Add.', 'Choose Replace receipt to file a new one.');
                  }
                : undefined
            }
          />
        </Modal>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  strip: { gap: Control.gap },
  thumb: { width: THUMB_WIDTH, gap: 6 },
  preview: { width: THUMB_WIDTH, height: THUMB_WIDTH * 1.3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  kind: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  missing: { minHeight: Control.chip, justifyContent: 'center' },
  missingLabel: { fontSize: 14 },
  options: { flexDirection: 'row', alignItems: 'stretch', gap: Control.gap },
  option: {
    flex: 1,
    height: Control.height,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
  },
  optionLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', textAlign: 'center' },
});
