import { Stack, router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';

import { PrimaryButton } from '@/components/primary-button';
import { ThemedView } from '@/components/themed-view';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { lookupWithCache } from '@/features/catalog/online/barcodeCache';
import { lookupIcecat } from '@/features/catalog/online/icecat';
import { fetchPageText } from '@/features/catalog/online/fetchPage';
import { lookupProduct } from '@/features/catalog/online/products';
import { parseQrAssetPayload } from '@/features/catalog/online/qrPayload';
import { FETCHING_PRODUCT_DETAILS, resolveScan, scanFormParams, type ResolvedScan } from '@/features/catalog/online/scanResolution';
import { SCAN_SAMPLES, type ScanSample } from '@/features/catalog/online/scanSamples';
import { productCodeFromScan } from '@/features/catalog/online/scannedCode';
import { qrCodeSvg } from '@/lib/qr';

interface StageOne {
  model?: string;
  serial?: string;
  barcode?: string;
  source?: string;
}

type Status = 'idle' | 'loading' | 'done' | 'error';

function blank(value: string | undefined): string {
  return value && value.trim() !== '' ? value : '—';
}

function QrMark({ value }: { value: string }) {
  const xml = useMemo(() => qrCodeSvg(value, '#111111').replace(' aria-label="Verification QR code"', ''), [value]);
  return (
    <View style={styles.qrPad}>
      <SvgXml xml={xml} width={148} height={148} />
    </View>
  );
}

/** Debug page for the scan pipeline. Each button runs the same parser and lookup as a camera scan. */
export default function ScanTestScreen() {
  const colors = useTheme();
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const generation = useRef(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [raw, setRaw] = useState('');
  const [stage1, setStage1] = useState<StageOne | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [log, setLog] = useState<string[]>([]);
  const [result, setResult] = useState<ResolvedScan | null>(null);

  const simulate = (sample: ScanSample) => {
    const ticket = generation.current + 1;
    generation.current = ticket;
    const payload = parseQrAssetPayload(sample.payload);
    setActiveId(sample.id);
    setRaw(sample.payload);
    setStage1({
      model: payload.model,
      serial: payload.serialNumber,
      barcode: productCodeFromScan(sample.payload) ?? undefined,
      source: payload.sourceUrl,
    });
    setResult(null);
    setLog([]);
    setStatus('loading');

    const notes: string[] = [];
    void resolveScan(sample.payload, {
      lookupBarcode: async (code) => {
        notes.push(`Barcode lookup ${code}`);
        try {
          return (await lookupWithCache(db, code, lookupProduct))?.product ?? null;
        } catch {
          notes.push('Barcode lookup failed');
          return null;
        }
      },
      fetchPage: async (url) => {
        notes.push(`Page ${url}`);
        return fetchPageText(url);
      },
      lookupCatalog: async (query) => {
        const label = [query.brand, query.model, query.gtin].filter(Boolean).join(' · ');
        notes.push(`Open Icecat ${label}`);
        return lookupIcecat(query);
      },
    })
      .then((scan) => {
        if (generation.current !== ticket) return;
        setLog(notes);
        setResult(scan);
        setStatus('done');
      })
      .catch(() => {
        if (generation.current !== ticket) return;
        setLog(notes);
        setStatus('error');
      });
  };

  const manual = result?.specs.find((row) => row.key.toLowerCase() === 'manual')?.value;
  const specRows = result?.specs.filter((row) => !['manual', 'source', 'barcode'].includes(row.key.toLowerCase())) ?? [];

  const cards = (
    <>
      <Text style={[styles.intro, { color: colors.textSecondary }]}>
        Ten sample codes. Simulate Scan runs the live parser, then Open Icecat and the page on this connection.
      </Text>
      <View style={styles.grid}>
        {SCAN_SAMPLES.map((sample) => {
          const selected = sample.id === activeId;
          return (
            <View
              key={sample.id}
              style={[styles.card, { borderColor: selected ? colors.accent : colors.border, backgroundColor: colors.background }]}>
              <Text style={[styles.group, { color: colors.textSecondary }]}>{sample.group}</Text>
              <Text style={[styles.cardTitle, { color: colors.text }]}>{sample.title}</Text>
              <QrMark value={sample.payload} />
              <PrimaryButton label="Simulate Scan" variant={selected ? 'primary' : 'secondary'} onPress={() => simulate(sample)} />
            </View>
          );
        })}
      </View>
    </>
  );

  const preview = (
    <>
          <Text style={[styles.panelTitle, { color: colors.text }]}>Preview</Text>
          {status === 'idle' ? (
            <Text style={[styles.muted, { color: colors.textSecondary }]}>Choose a code.</Text>
          ) : (
            <>
              <Field label="Raw decoded string" value={raw} colors={colors} />
              <Text style={[styles.section, { color: colors.textSecondary }]}>Stage 1 identifiers</Text>
              <Field label="Model" value={blank(stage1?.model)} colors={colors} />
              <Field label="Serial" value={blank(stage1?.serial)} colors={colors} />
              <Field label="Barcode" value={blank(stage1?.barcode)} colors={colors} />
              <Field label="Source" value={blank(stage1?.source)} colors={colors} />

              <Text style={[styles.section, { color: colors.textSecondary }]}>Stage 2 lookup</Text>
              {status === 'loading' ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={colors.accent} />
                  <Text style={[styles.muted, { color: colors.text }]}>{FETCHING_PRODUCT_DETAILS}</Text>
                </View>
              ) : null}
              {status === 'error' ? (
                <Text style={[styles.muted, { color: colors.tones.danger.foreground }]}>The lookup stopped before it returned.</Text>
              ) : null}
              {status === 'done' ? (
                <Text style={[styles.muted, { color: colors.textSecondary }]}>
                  {log.length > 0 ? log.join('\n') : 'Nothing on this connection was asked.'}
                </Text>
              ) : null}

              {result ? (
                <>
                  <Text style={[styles.section, { color: colors.textSecondary }]}>Fetched results</Text>
                  <Field label="Product name" value={blank(result.name)} colors={colors} />
                  <Field label="Brand" value={blank(result.brand)} colors={colors} />
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Product image</Text>
                  {result.photo ? (
                    <Image source={{ uri: result.photo }} style={styles.photo} contentFit="contain" accessibilityLabel="Product image" />
                  ) : (
                    <Text style={[styles.muted, { color: colors.textSecondary }]}>No image returned.</Text>
                  )}
                  <Text style={[styles.label, { color: colors.textSecondary }]}>Key specs</Text>
                  {specRows.length === 0 ? (
                    <Text style={[styles.muted, { color: colors.textSecondary }]}>No specs returned.</Text>
                  ) : (
                    specRows.map((row) => (
                      <View key={row.key} style={[styles.spec, { borderColor: colors.border }]}>
                        <Text style={[styles.specKey, { color: colors.textSecondary }]}>{row.key}</Text>
                        <Text selectable style={[styles.specValue, { color: colors.text }]}>
                          {row.value}
                        </Text>
                      </View>
                    ))
                  )}
                  <Field label="Manual / setup" value={manual ?? result.notes ?? '—'} colors={colors} />
                  <PrimaryButton
                    label="Open in Wizard"
                    onPress={() => router.push({ pathname: '/asset/new', params: scanFormParams(result) })}
                  />
                </>
              ) : null}
            </>
          )}
    </>
  );

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen options={{ title: 'Scan test', headerShown: true, headerTitleAlign: 'center' }} />
      {wide ? (
        <View style={styles.bodyRow}>
          <ScrollView style={styles.column} contentContainerStyle={styles.cards}>
            {cards}
          </ScrollView>
          <ScrollView
            style={[styles.panel, { borderColor: colors.border, backgroundColor: colors.backgroundSheet }]}
            contentContainerStyle={styles.panelContent}>
            {preview}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.cards}>
          {cards}
          <View style={[styles.stackedPreview, { borderColor: colors.border, backgroundColor: colors.backgroundSheet }]}>
            {preview}
          </View>
        </ScrollView>
      )}
    </ThemedView>
  );
}

function Field({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: { text: string; textSecondary: string };
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <Text selectable style={[styles.value, { color: colors.text }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bodyRow: { flex: 1, flexDirection: 'row' },
  column: { flex: 1, minWidth: 0 },
  cards: { padding: Spacing.three, gap: Spacing.three },
  intro: { fontSize: 14, lineHeight: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  card: { width: 220, borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.two },
  group: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase' },
  cardTitle: { fontSize: 16 },
  qrPad: { backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', padding: Spacing.two },
  panel: { width: 400, flexGrow: 0, borderLeftWidth: StyleSheet.hairlineWidth },
  stackedPreview: { borderTopWidth: StyleSheet.hairlineWidth, marginHorizontal: -Spacing.three },
  panelContent: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  panelTitle: { fontSize: 22 },
  section: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase' },
  field: { gap: 4 },
  label: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase' },
  value: { fontSize: 15, lineHeight: 21 },
  muted: { fontSize: 14, lineHeight: 20 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  photo: { width: '100%', height: 180, backgroundColor: '#FFFFFF' },
  spec: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.two, gap: 2 },
  specKey: { fontSize: 12 },
  specValue: { fontSize: 15 },
});
