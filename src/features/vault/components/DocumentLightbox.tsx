import { SymbolView } from 'expo-symbols';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Typography, useTheme } from '@/core/theme';
import { isImageDocument } from '@/features/media/documents';
import type { VaultDocument } from '@/types/asset';

import { DOCUMENT_KIND_LABELS } from '../documentKinds';
import { LightboxControls } from './LightboxControls';
import { ZoomableImage } from './ZoomableImage';

interface DocumentLightboxProps {
  document: VaultDocument;
  onClose: () => void;
  onShare: () => void;
  onPrint: () => void;
  onDelete: () => void;
}

/** Full-screen studio viewer: a darkroom backdrop, a pinch-to-zoom image and the document toolbar. */
export function DocumentLightbox({ document, onClose, onShare, onPrint, onDelete }: DocumentLightboxProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const isImage = isImageDocument(document.fileUri, document.mimeType);

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: colors.darkroom }]}>
      <View style={[styles.top, { paddingTop: Math.max(insets.top, 12) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          onPress={onClose}
          style={[styles.close, { backgroundColor: colors.darkroomRaised }]}>
          <SymbolView name={{ ios: 'xmark', android: 'close' }} tintColor={colors.onMedia} size={16} />
        </Pressable>
        <View style={styles.titles}>
          <Text style={[styles.title, { color: colors.onMedia }]} numberOfLines={1}>
            {document.title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.onMedia }]} numberOfLines={1}>
            {DOCUMENT_KIND_LABELS[document.kind].toUpperCase()}
            {document.assetName ? `  •  ${document.assetName}` : ''}
          </Text>
        </View>
        <View style={styles.close} />
      </View>

      {isImage ? (
        <ZoomableImage uri={document.fileUri} accessibilityLabel={document.title} />
      ) : (
        <View style={styles.noPreview}>
          <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.onMedia} size={48} />
          <Text style={[styles.noPreviewText, { color: colors.onMedia }]}>
            No preview for this file type. Share or print it instead.
          </Text>
        </View>
      )}

      <LightboxControls onShare={onShare} onPrint={onPrint} onDelete={onDelete} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 12 },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1, minWidth: 0, alignItems: 'center', gap: 2 },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  subtitle: { ...Typography.micro, fontSize: 9, letterSpacing: 1.2, opacity: 0.6 },
  noPreview: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 40 },
  noPreviewText: { fontSize: 14, textAlign: 'center', opacity: 0.7 },
});
