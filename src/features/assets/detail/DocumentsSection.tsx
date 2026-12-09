import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { memo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetDocuments } from '@/db/hooks';
import { deleteDocument } from '@/db/repositories/documentBin';
import { createDocument } from '@/db/repositories/documents';
import { acquireImage } from '@/features/media/acquireImage';
import { isImageDocument, shareDocument } from '@/features/media/documents';
import { printDocument } from '@/features/media/printDocument';
import { previewKind } from '@/features/media/documentPreview';
import { documentStatusLine } from '@/features/records/documentFiling';
import { DocumentLightbox } from '@/features/vault/components/DocumentLightbox';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { openDocument } from '@/features/vault/openDocument';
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

/** The item's receipt file when it was saved on the item and not also filed as its own document. */
function receiptOnly(asset: Asset, documents: readonly VaultDocument[]): VaultDocument | null {
  const uri = asset.receiptUrl?.trim() ?? '';
  if (
    uri === '' ||
    documents.some((document) => document.fileUri === uri || (document.kind === 'receipt' && document.fileUri.trim() !== ''))
  ) {
    return null;
  }
  return {
    id: `receipt-${asset.id}`,
    assetId: asset.id,
    kind: 'receipt',
    title: `${asset.name} receipt`,
    fileUri: uri,
    createdAt: 0,
  };
}

/**
 * Everything filed for this item. One Add menu files a receipt, a warranty card, or a manual/PDF.
 * Item photos stay on Edit.
 */
export function DocumentsSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data } = useAssetDocuments(asset.id);
  const documents = data ?? NO_DOCUMENTS;
  const withFiles = documents.filter((document) => document.fileUri.trim() !== '');
  const looseReceipt = receiptOnly(asset, withFiles);
  const filed = looseReceipt ? [looseReceipt, ...withFiles] : withFiles;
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
      Alert.alert('Could not save the warranty card', error instanceof Error ? error.message : String(error));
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
    <Section title="Documents" action={{ label: isAdding ? 'Cancel' : 'Add', onPress: () => setIsAdding((open) => !open) }}>
      {isAdding ? (
        <View style={styles.options}>
          {options.map((option) => (
            <Pressable
              key={option.label}
              accessibilityRole="button"
              onPress={choose(option.run)}
              style={({ pressed }) => [styles.option, { borderColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
              <Text style={[styles.optionLabel, { color: colors.text }]}>{option.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {unfiled.map((document) => (
        <Pressable
          key={document.id}
          accessibilityRole="button"
          accessibilityLabel={`${DOCUMENT_KIND_LABELS[document.kind]} not filed. Add the file.`}
          onPress={choose(document.kind === 'warranty' ? saveWarranty : document.kind === 'receipt' ? scanReceipt : options[2].run)}
          style={styles.missing}>
          <Text style={[styles.missingLabel, { color: colors.textSecondary }]}>
            {`${DOCUMENT_KIND_LABELS[document.kind]} · Not filed`}
          </Text>
        </Pressable>
      ))}

      {filed.length === 0 && unfiled.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>Nothing filed yet.</Text>
      ) : filed.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {filed.map((document) => (
            <Thumb
              key={document.id}
              document={document}
              asset={asset}
              onPress={() => {
                if (previewKind(document.fileUri, document.mimeType) === 'missing') return;
                if (document.id.startsWith('receipt-')) setLoose(document);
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
            onDelete={() => {
              setLoose(null);
              Alert.alert('Replace this receipt from Add.', 'Choose Replace receipt to file a new one.');
            }}
          />
        </Modal>
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 14 },
  strip: { gap: Spacing.three - 4 },
  thumb: { width: THUMB_WIDTH, gap: 6 },
  preview: { width: THUMB_WIDTH, height: THUMB_WIDTH * 1.3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  kind: { fontFamily: LABEL_FONT, fontSize: 9, letterSpacing: 1.4, textTransform: 'uppercase' },
  missing: { minHeight: 36, justifyContent: 'center' },
  missingLabel: { fontSize: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: { borderWidth: StyleSheet.hairlineWidth, paddingVertical: 10, paddingHorizontal: 14 },
  optionLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
});
