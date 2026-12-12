import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Card } from '@/components/Card';
import { useRipple } from '@/components/useRipple';
import { Radius, Typography, useTheme } from '@/core/theme';
import { isImageDocument } from '@/features/media/documents';
import { toIsoDate, formatShortDate } from '@/lib/dates';
import { formatBytes } from '@/lib/format';
import type { VaultDocument } from '@/types/asset';

import { DOCUMENT_KIND_LABELS } from '../documentKinds';

interface DocumentRowProps {
  document: VaultDocument;
  onOpen: (document: VaultDocument) => void;
  /** Where the document is filed, e.g. Work or Unfiled. */
  filingTag?: string;
}

function describe(document: VaultDocument): string {
  const parts = [formatShortDate(toIsoDate(new Date(document.createdAt)))];
  if (document.sizeBytes) parts.push(formatBytes(document.sizeBytes));
  return parts.join(' · ');
}

/** One stored file: a document-proportioned preview, title, kind, owning item and size. Tapping opens it. */
function DocumentRowComponent({ document, onOpen, filingTag }: DocumentRowProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const isImage = isImageDocument(document.fileUri, document.mimeType);

  return (
    <Card style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${document.title}`}
        android_ripple={ripple}
        onPress={() => onOpen(document)}
        style={styles.main}>
        {isImage ? (
          <AssetPhoto uri={document.fileUri} style={[styles.thumb, { borderColor: colors.border }]} />
        ) : (
          <View style={[styles.thumb, styles.fileIcon, { backgroundColor: colors.backgroundSelected, borderColor: colors.border }]}>
            <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.textSecondary} size={24} />
          </View>
        )}
        <View style={styles.text}>
          <Text style={[styles.kind, { color: colors.accent }]} numberOfLines={1}>
            {filingTag ?? DOCUMENT_KIND_LABELS[document.kind]}
          </Text>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {document.title}
          </Text>
          <Text style={[styles.item, { color: colors.textSecondary }]} numberOfLines={1}>
            {document.assetName ?? 'Not linked to an item'}
          </Text>
          <Text style={[styles.meta, { color: colors.textMuted }]} numberOfLines={1}>
            {describe(document)}
          </Text>
        </View>
      </Pressable>
    </Card>
  );
}

export const DocumentRow = memo(DocumentRowComponent);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    gap: 8,
  },
  main: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: 64, height: 84, borderRadius: Radius.chip, borderWidth: StyleSheet.hairlineWidth },
  fileIcon: { alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, minWidth: 0, gap: 4 },
  kind: { fontSize: 12, fontWeight: '600' },
  title: { ...Typography.heading, fontSize: 16, lineHeight: 21 },
  item: { fontSize: 13 },
  meta: { ...Typography.tabular, fontSize: 12 },
});
