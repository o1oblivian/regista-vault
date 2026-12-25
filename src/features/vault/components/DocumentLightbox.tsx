import { File } from 'expo-file-system';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Typography, useTheme } from '@/core/theme';
import { previewKind } from '@/features/media/documentPreview';
import { haptics } from '@/lib/haptics';
import { getWebView } from '@/lib/webView';
import type { VaultDocument } from '@/types/asset';

import { DOCUMENT_KIND_LABELS } from '../documentKinds';
import { LightboxControls } from './LightboxControls';
import { ZoomableImage } from './ZoomableImage';

const PdfWebView = getWebView();

function fileIsPresent(uri: string): boolean {
  if (!uri.startsWith('file://')) return true;
  try {
    return new File(uri).exists;
  } catch {
    return true;
  }
}

function pdfHtml(base64: string): string {
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1" />
<style>
  html, body { margin: 0; background: #111; color: #ddd; font-family: sans-serif; touch-action: pan-y; }
  canvas { display: block; width: 100%; height: auto; margin: 0 0 12px; }
  p { padding: 24px; line-height: 1.5; }
</style>
<script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head><body>
<div id="pages"></div>
<script>
  const fail = (message) => { document.body.innerHTML = '<p>' + message + '</p>'; };
  try {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const raw = atob(${JSON.stringify(base64)});
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    pdfjsLib.getDocument({ data: bytes }).promise.then(async (pdf) => {
      const root = document.getElementById('pages');
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const viewport = page.getViewport({ scale: 1.4 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        root.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      }
    }).catch(() => fail('This PDF is on file. Share or print it to open it.'));
  } catch (error) {
    fail('This PDF is on file. Share or print it to open it.');
  }
</script>
</body></html>`;
}

function PdfPreview({ uri }: { uri: string }) {
  const colors = useTheme();
  const [html, setHtml] = useState<string | null>(Platform.OS === 'ios' && uri.startsWith('file://') ? '' : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios' && uri.startsWith('file://')) return;
    let cancelled = false;
    new File(uri)
      .base64()
      .then((base64) => {
        if (!cancelled) setHtml(pdfHtml(base64));
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [uri]);

  if (!PdfWebView || failed) {
    return (
      <Notice
        message="This PDF is on file. Share or print it to open it."
      />
    );
  }
  if (html === null) {
    return <ActivityIndicator color={colors.onMedia} style={styles.noPreview} />;
  }
  if (html === '' && Platform.OS === 'ios') {
    return (
      <PdfWebView
        source={{ uri }}
        style={styles.preview}
        originWhitelist={['*']}
        allowFileAccess
        allowingReadAccessToURL={uri}
      />
    );
  }
  return <PdfWebView source={{ html }} style={styles.preview} originWhitelist={['*']} />;
}

function Notice({ message }: { message: string }) {
  const colors = useTheme();
  return (
    <View style={styles.noPreview}>
      <SymbolView name={{ ios: 'doc.richtext', android: 'description' }} tintColor={colors.onMedia} size={48} />
      <Text style={[styles.noPreviewText, { color: colors.onMedia }]}>{message}</Text>
    </View>
  );
}

interface DocumentLightboxProps {
  document: VaultDocument;
  /** Papers a sideways swipe can reach, in order. One paper means there is nothing to swipe to. */
  lane?: readonly VaultDocument[];
  onSelect?: (document: VaultDocument) => void;
  onClose: () => void;
  onShare: () => void;
  onPrint: () => void;
  /** Left out when the paper may only be viewed. */
  onDelete?: () => void;
}

/** Full-screen studio viewer: a darkroom backdrop, a pinch-to-zoom image and the document toolbar. */
export function DocumentLightbox({ document, lane, onSelect, onClose, onShare, onPrint, onDelete }: DocumentLightboxProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [failedId, setFailedId] = useState<string | null>(null);
  const imageFailed = failedId === document.id;
  const papers = lane && lane.some((item) => item.id === document.id) ? lane : [document];
  const index = Math.max(0, papers.findIndex((item) => item.id === document.id));
  const total = papers.length;
  const kind = fileIsPresent(document.fileUri) ? previewKind(document.fileUri, document.mimeType) : 'missing';
  const offset = useSharedValue(0);
  const indexSv = useSharedValue(index);
  const totalSv = useSharedValue(total);
  const widthSv = useSharedValue(width);
  const turn = (nextIndex: number) => {
    const next = papers[nextIndex];
    if (!next || next.id === document.id) return;
    haptics.select();
    onSelect?.(next);
  };

  useEffect(() => {
    indexSv.set(index);
    totalSv.set(total);
    widthSv.set(width);
    offset.set(0);
  }, [index, total, width, indexSv, totalSv, widthSv, offset]);

  const swipe = Gesture.Pan()
    .enabled(total > 1)
    .maxPointers(1)
    .activeOffsetX([-28, 28])
    .failOffsetY([-18, 18])
    .onUpdate((event) => {
      const atStart = indexSv.get() <= 0 && event.translationX > 0;
      const atEnd = indexSv.get() >= totalSv.get() - 1 && event.translationX < 0;
      offset.set(atStart || atEnd ? event.translationX * 0.22 : event.translationX);
    })
    .onEnd((event) => {
      const current = indexSv.get();
      const last = totalSv.get() - 1;
      const forward = event.translationX < -64 || event.velocityX < -700;
      const back = event.translationX > 64 || event.velocityX > 700;
      const page = widthSv.get() || 1;
      if (forward && current < last) {
        offset.set(
          withTiming(-page, { duration: 160 }, (finished) => {
            if (finished) runOnJS(turn)(current + 1);
          })
        );
        return;
      }
      if (back && current > 0) {
        offset.set(
          withTiming(page, { duration: 160 }, (finished) => {
            if (finished) runOnJS(turn)(current - 1);
          })
        );
        return;
      }
      offset.set(withTiming(0, { duration: 180 }));
    });

  const stageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.get() }],
  }));
  const place = total > 1 ? `  •  ${index + 1} OF ${total}` : '';
  const swipeHint =
    total > 1
      ? `${document.title}. ${index + 1} of ${total}. Swipe left for the next one. Swipe right for the previous one.`
      : document.title;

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
            {place}
          </Text>
        </View>
        <View style={styles.close} />
      </View>

      <GestureDetector gesture={swipe} touchAction="pan-y">
        <Animated.View style={[styles.stage, stageStyle]} accessibilityLabel={swipeHint}>
          {kind === 'missing' ? (
            <Notice message="This file is not on the phone. Add it again from Documents." />
          ) : kind === 'pdf' ? (
            <PdfPreview key={document.id} uri={document.fileUri} />
          ) : kind === 'image' && !imageFailed ? (
            <ZoomableImage
              key={document.id}
              uri={document.fileUri}
              accessibilityLabel={document.title}
              onError={() => setFailedId(document.id)}
            />
          ) : (
            <Notice message="No preview for this file type. Share or print it instead." />
          )}
        </Animated.View>
      </GestureDetector>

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
  subtitle: { ...Typography.micro, fontSize: 11, letterSpacing: 1.2, opacity: 0.7 },
  stage: { flex: 1 },
  preview: { flex: 1, backgroundColor: 'transparent' },
  noPreview: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 40 },
  noPreviewText: { fontSize: 14, textAlign: 'center', opacity: 0.7 },
});
