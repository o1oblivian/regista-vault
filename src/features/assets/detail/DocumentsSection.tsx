import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { memo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAssetDocuments } from '@/db/hooks';
import { isImageDocument } from '@/features/media/documents';
import { attachImageToAsset } from '@/features/vault/attachProof';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import { openDocument } from '@/features/vault/openDocument';
import type { Asset, VaultDocument } from '@/types/asset';

import { Section } from './Section';
import { useProofActions } from './useProofActions';

const NO_DOCUMENTS: VaultDocument[] = [];
const THUMB_WIDTH = 78;

const Thumb = memo(function Thumb({ document }: { document: VaultDocument }) {
  const colors = useTheme();
  const isImage = isImageDocument(document.fileUri, document.mimeType);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${document.title}`}
      onPress={() => openDocument(document)}
      style={({ pressed }) => [styles.thumb, { opacity: pressed ? 0.75 : 1 }]}>
      <View style={[styles.preview, { backgroundColor: colors.backgroundSelected }]}>
        {isImage ? (
          <AssetPhoto uri={document.fileUri} style={StyleSheet.absoluteFill} />
        ) : (
          <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.textSecondary} size={28} />
        )}
      </View>
      <Text style={[styles.kind, { color: colors.textSecondary }]} numberOfLines={1}>
        {DOCUMENT_KIND_LABELS[document.kind]}
      </Text>
    </Pressable>
  );
});

/**
 * Everything filed for this item as a strip of previews. One "Add" opens the four ways to file something,
 * so the page does not carry a row of buttons while nothing is being added.
 */
export function DocumentsSection({ asset }: { asset: Asset }) {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { data } = useAssetDocuments(asset.id);
  const documents = data ?? NO_DOCUMENTS;
  const { scanReceipt } = useProofActions(asset);
  const [isAdding, setIsAdding] = useState(false);

  const choose = (run: () => void | Promise<unknown>) => () => {
    setIsAdding(false);
    void run();
  };

  const options = [
    { label: asset.receiptUrl ? 'Replace receipt' : 'Receipt', run: scanReceipt },
    { label: 'Warranty card', run: () => attachImageToAsset(db, asset, 'warranty') },
    { label: 'Photo', run: () => attachImageToAsset(db, asset, 'other') },
    { label: 'PDF', run: () => router.push({ pathname: '/document/new', params: { assetId: asset.id } }) },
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

      {documents.length === 0 ? (
        <Text style={[styles.empty, { color: colors.textSecondary }]}>Nothing filed yet.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
          {documents.map((document) => (
            <Thumb key={document.id} document={document} />
          ))}
        </ScrollView>
      )}
    </Section>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 14 },
  strip: { gap: Spacing.three - 4 },
  thumb: { width: THUMB_WIDTH, gap: 6 },
  preview: { width: THUMB_WIDTH, height: THUMB_WIDTH * 1.3, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  kind: { fontFamily: LABEL_FONT, fontSize: 9, letterSpacing: 1.4, textTransform: 'uppercase' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  option: { borderWidth: StyleSheet.hairlineWidth, paddingVertical: 10, paddingHorizontal: 14 },
  optionLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
});
