import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { RedRule } from '@/components/RedRule';
import { useRipple } from '@/components/useRipple';
import { HEADING_FONT, LABEL_FONT, useTheme } from '@/core/theme';
import { isImageDocument } from '@/features/media/documents';
import type { VaultDocument } from '@/types/asset';

import { DOCUMENT_KIND_LABELS } from '../documentKinds';

interface DocumentTileProps {
  document: VaultDocument;
  width: number;
  onOpen: (document: VaultDocument) => void;
  /** Where the document is filed, e.g. Work or Unfiled. */
  filingTag?: string;
}

/** The tile view of one stored file: a portrait preview, then its kind, title and the item it belongs to. */
function DocumentTileComponent({ document, width, onOpen, filingTag }: DocumentTileProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const isImage = isImageDocument(document.fileUri, document.mimeType);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open ${document.title}`}
      android_ripple={ripple}
      onPress={() => onOpen(document)}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.85 : 1 }]}>
      <View style={[styles.preview, { width, height: width * 1.25, backgroundColor: colors.backgroundSelected }]}>
        {isImage ? (
          <AssetPhoto uri={document.fileUri} style={StyleSheet.absoluteFill} />
        ) : (
          <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.textSecondary} size={36} />
        )}
      </View>
      <View style={styles.details}>
        <Text style={[styles.kind, { color: colors.textMuted }]} numberOfLines={1}>
          {filingTag ?? DOCUMENT_KIND_LABELS[document.kind]}
        </Text>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {document.title}
        </Text>
        <RedRule style={styles.rule} />
        <Text style={[styles.item, { color: colors.textSecondary }]} numberOfLines={1}>
          {document.assetName ?? 'Not linked to an item'}
        </Text>
      </View>
    </Pressable>
  );
}

export const DocumentTile = memo(DocumentTileComponent);

const styles = StyleSheet.create({
  preview: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  details: { gap: 4, paddingTop: 10, paddingBottom: 6 },
  kind: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { fontFamily: HEADING_FONT, fontSize: 12, lineHeight: 17, letterSpacing: 0.6 },
  rule: { marginVertical: 2 },
  item: { fontSize: 12 },
});
