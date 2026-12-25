import { SymbolView } from 'expo-symbols';
import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { Card } from '@/components/Card';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { HEADING_FONT, LABEL_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import { binDaysLeft } from '@/db/repositories/bin';
import { isVaultItem } from '@/domain/vault/vaultPrivacy';
import { isImageDocument } from '@/features/media/documents';
import { kindLabel } from '@/features/registry/registry';
import { DOCUMENT_KIND_LABELS } from '@/features/vault/documentKinds';
import type { BinnedAsset, BinnedDocument } from '@/types/asset';

/** "12 days left", "1 day left", or "Clears today" on the last day. */
export function formatBinCountdown(daysLeft: number): string {
  if (daysLeft <= 0) return 'Clears today';
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
}

interface BinRowProps {
  title: string;
  subtitle: string;
  deletedAt: number;
  /** A photo or a document preview; documents without an image preview show an icon. */
  imageUri?: string;
  onRestore: () => void;
  /** Left out for a Luxury item, which cannot be deleted from outside its Vault. */
  onDeleteForever?: () => void;
}

/** One thing in the bin: what it was, how long it has left, and the two things you can do about it. */
const BinRow = memo(function BinRow({ title, subtitle, deletedAt, imageUri, onRestore, onDeleteForever }: BinRowProps) {
  const colors = useTheme();

  return (
    <Card style={styles.row}>
      {imageUri ? (
        <AssetPhoto uri={imageUri} style={styles.thumb} />
      ) : (
        <View style={[styles.thumb, styles.icon, { backgroundColor: colors.backgroundSelected }]}>
          <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.textSecondary} size={22} />
        </View>
      )}
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
          {subtitle}
        </Text>
        <Text style={[styles.countdown, { color: colors.textMuted }]}>{formatBinCountdown(binDaysLeft(deletedAt))}</Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Restore ${title}`} hitSlop={LINK_HIT_SLOP} onPress={onRestore}>
            <Text style={[styles.action, { color: colors.text }]}>Restore</Text>
          </Pressable>
          {onDeleteForever ? <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Delete ${title} forever`}
            hitSlop={LINK_HIT_SLOP}
            onPress={onDeleteForever}>
            <Text style={[styles.action, { color: colors.danger }]}>Delete forever</Text>
          </Pressable> : null}
        </View>
      </View>
    </Card>
  );
});

interface BinnedAssetRowProps {
  asset: BinnedAsset;
  onRestore: (asset: BinnedAsset) => void;
  onDeleteForever: (asset: BinnedAsset) => void;
}

export function BinnedAssetRow({ asset, onRestore, onDeleteForever }: BinnedAssetRowProps) {
  return (
    <BinRow
      title={asset.name}
      subtitle={`${asset.brand} · ${kindLabel(asset)}`}
      deletedAt={asset.deletedAt}
      imageUri={asset.photoUrl}
      onRestore={() => onRestore(asset)}
      onDeleteForever={isVaultItem(asset) ? undefined : () => onDeleteForever(asset)}
    />
  );
}

interface BinnedDocumentRowProps {
  document: BinnedDocument;
  onRestore: (document: BinnedDocument) => void;
  onDeleteForever: (document: BinnedDocument) => void;
}

export function BinnedDocumentRow({ document, onRestore, onDeleteForever }: BinnedDocumentRowProps) {
  const isImage = isImageDocument(document.fileUri, document.mimeType);
  const owner = document.assetName ? ` · ${document.assetName}` : '';

  return (
    <BinRow
      title={document.title}
      subtitle={`${DOCUMENT_KIND_LABELS[document.kind]}${owner}`}
      deletedAt={document.deletedAt}
      imageUri={isImage ? document.fileUri : undefined}
      onRestore={() => onRestore(document)}
      onDeleteForever={document.isVaultItem ? undefined : () => onDeleteForever(document)}
    />
  );
}

const THUMB = 56;

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three, paddingVertical: Spacing.three },
  thumb: { width: THUMB, height: THUMB * 1.25 },
  icon: { alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  title: { fontFamily: HEADING_FONT, fontSize: 14, lineHeight: 19, letterSpacing: 0.4 },
  subtitle: { fontSize: 13 },
  countdown: { ...Typography.micro, fontSize: 11, marginTop: 2 },
  actions: { flexDirection: 'row', gap: Spacing.four, marginTop: Spacing.two },
  action: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
});
