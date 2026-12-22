import { createElement, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, useTheme } from '@/core/theme';
import { errorMessage } from '@/lib/errorMessage';
import { getWebView } from '@/lib/webView';

import type { ExportPdfChoice, ExportPdfRequest } from './previewExportPdf';

const PdfWebView = getWebView();

interface PdfExportPreviewProps {
  request: ExportPdfRequest;
  onChoice: (choice: ExportPdfChoice) => void;
}

/** In-app records preview. Pinch to zoom, then share the PDF or open the print spooler. */
export function PdfExportPreview({ request, onChoice }: PdfExportPreviewProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<'share' | 'print' | null>(null);

  const run = async (kind: 'share' | 'print') => {
    const action = kind === 'share' ? request.onShare : request.onPrint;
    if (!action) {
      onChoice(kind);
      return;
    }
    setBusy(kind);
    try {
      await action();
    } catch (error) {
      Alert.alert(kind === 'share' ? 'Could not share the PDF' : 'Could not print the PDF', errorMessage(error));
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.darkroom, paddingTop: insets.top }]}>
      <View style={styles.top}>
        <Text style={[styles.title, { color: colors.onMedia }]} numberOfLines={1}>
          {request.title}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={() => onChoice('cancel')}>
          <Text style={[styles.close, { color: colors.onMedia }]}>Close</Text>
        </Pressable>
      </View>

      <View style={styles.stage}>
        {request.html && Platform.OS === 'web'
          ? createElement('iframe', {
              id: 'export-pdf-preview',
              title: request.title,
              srcDoc: request.html,
              style: styles.frame,
            })
          : null}
        {request.html && Platform.OS !== 'web' && PdfWebView ? (
          <PdfWebView
            source={{ html: request.html }}
            style={styles.preview}
            originWhitelist={['*']}
            javaScriptEnabled
            scalesPageToFit={false}
            setBuiltInZoomControls
            setDisplayZoomControls={false}
            nestedScrollEnabled
          />
        ) : null}
        {request.html && Platform.OS !== 'web' && !PdfWebView ? (
          <Text style={styles.missing}>This build cannot show the records pack preview.</Text>
        ) : null}
      </View>

      <View style={[styles.actions, { paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
        {request.canShare ? (
          <PrimaryButton
            label="Share"
            loading={busy === 'share'}
            disabled={busy !== null}
            onPress={() => {
              void run('share');
            }}
          />
        ) : null}
        <PrimaryButton
          label="Print / Save PDF"
          variant={request.canShare ? 'secondary' : 'primary'}
          loading={busy === 'print'}
          disabled={busy !== null}
          onPress={() => {
            void run('print');
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingHorizontal: Spacing.three, paddingBottom: Spacing.two },
  title: { flex: 1, fontSize: 18, fontWeight: '700' },
  close: { fontSize: 16, fontWeight: '600' },
  stage: { flex: 1, backgroundColor: '#fff' },
  preview: { flex: 1, backgroundColor: '#fff' },
  frame: { flex: 1, width: '100%', height: '100%', borderWidth: 0, backgroundColor: '#fff' } as const,
  missing: { padding: Spacing.four, fontSize: 16, color: '#111' },
  actions: { gap: Spacing.two, paddingHorizontal: Spacing.three, paddingTop: Spacing.two },
});
