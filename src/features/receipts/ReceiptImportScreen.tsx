import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency, useTaxRateOverrides } from '@/db/hooks';
import { capitalizeItemName } from '@/domain/assets/itemName';
import { suggestedTaxAmount } from '@/domain/tax/taxAmount';
import { formatTaxRate, parseTaxRate, resolvedTaxRate, taxPresetFor } from '@/domain/tax/taxPresets';
import { FormField } from '@/features/assets/form/components/FormField';
import { PriceTaxFields } from '@/features/assets/form/components/PriceTaxFields';
import { emptyFormValues } from '@/features/assets/form/formValues';
import { taxPrefillPatch } from '@/features/assets/form/taxPrefill';
import { deviceRecognizer, extractFromImage, OCR_TIMEOUT_MS, type RecognizeText } from '@/features/capture/extract/extractFromImage';
import { parseDocumentText } from '@/features/capture/extract/parseDocumentText';
import { captureWithFeedback } from '@/features/media/acquireImage';
import { isImageDocument, isPdfDocument, pickDocument } from '@/features/media/documents';
import { PlateReader, recognizeReceiptPdf, recognizeReceiptPhoto } from '@/features/scan/components/PlateReader';
import { todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { readLocalBytes, writeCacheFile } from '@/lib/mediaStorage';
import { getWebView } from '@/lib/webView';

import { jpegFromPdf, textFromPdf } from './pdfText';
import {
  factsFromExtraction,
  hasReceiptFacts,
  itemDraftFromFacts,
  mergeReceiptFacts,
  nameFromReceipt,
  receiptFactRows,
  receiptReadNote,
  receiptTextIsEnough,
  type ReceiptFacts,
  type ReceiptKind,
  type ReceiptPhase,
} from './receiptDraft';

interface ChosenFile {
  uri: string;
  name: string;
  kind: ReceiptKind;
}

async function readPdf(
  uri: string,
  recognize: RecognizeText | null,
  today: string,
  timeoutMs: number
): Promise<{ facts: ReceiptFacts; phase: ReceiptPhase }> {
  let bytes: Uint8Array | null = null;
  try {
    bytes = await readLocalBytes(uri);
  } catch (error) {
    console.warn('Could not read a PDF receipt', error);
  }
  let text = '';
  let jpeg: Uint8Array | undefined;
  if (bytes) {
    try {
      text = textFromPdf(bytes);
      jpeg = jpegFromPdf(bytes);
    } catch (error) {
      console.warn('Could not read the words in a PDF receipt', error);
    }
  }
  let facts = text === '' ? {} : factsFromExtraction(parseDocumentText(text, 'receipt', { today }));
  let unavailable = false;
  const pull = async (target: string, reader: RecognizeText) => {
    const outcome = await extractFromImage(target, 'receipt', reader, today, timeoutMs);
    if (outcome.status === 'found') facts = mergeReceiptFacts(facts, factsFromExtraction(outcome.fields));
    else if (outcome.status === 'unavailable') unavailable = true;
  };
  // A page of text that already has the price and the product is enough. A picture, or a scan, fills what it dropped.
  if (!receiptTextIsEnough(facts, text) && jpeg) {
    try {
      const photoUri = await writeCacheFile(jpeg, 'jpg');
      const photoReader = deviceRecognizer() ?? recognizeReceiptPhoto;
      await pull(photoUri, photoReader);
    } catch (error) {
      console.warn('Could not read the picture inside a PDF receipt', error);
    }
  }
  if (!receiptTextIsEnough(facts, text) && recognize) {
    try {
      await pull(uri, recognize);
    } catch (error) {
      console.warn('Could not read a PDF receipt page', error);
    }
  }
  if (hasReceiptFacts(facts)) return { facts, phase: 'found' };
  if (unavailable) return { facts: {}, phase: 'unavailable' };
  return { facts: {}, phase: 'none' };
}

/** A file named like a photo can still be a PDF. Its words are tried before a photo reader. */
async function embeddedPdfText(uri: string): Promise<string> {
  try {
    const bytes = await readLocalBytes(uri);
    if (bytes.length < 5 || String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0, bytes[2] ?? 0, bytes[3] ?? 0) !== '%PDF') return '';
    return textFromPdf(bytes);
  } catch (error) {
    console.warn('Could not check a receipt file', error);
    return '';
  }
}

/** How long a receipt read may take, including the first download of the on-phone reader. */
const WEB_READ_MS = 90_000;

async function readChosen(
  file: ChosenFile,
  recognize: RecognizeText | null,
  timeoutMs: number
): Promise<{ facts: ReceiptFacts; phase: ReceiptPhase }> {
  const today = todayIso();
  if (file.kind === 'pdf') return readPdf(file.uri, recognize, today, timeoutMs);
  const embedded = await embeddedPdfText(file.uri);
  const fromText = embedded === '' ? {} : factsFromExtraction(parseDocumentText(embedded, 'receipt', { today }));
  // A shop name on its own is not enough. The picture can still hold the price, the tax and the model.
  if (receiptTextIsEnough(fromText, embedded)) return { facts: fromText, phase: 'found' };
  if (!recognize) {
    if (hasReceiptFacts(fromText)) return { facts: fromText, phase: 'found' };
    return { facts: {}, phase: 'unavailable' };
  }
  const outcome = await extractFromImage(file.uri, 'receipt', recognize, today, timeoutMs);
  if (outcome.status === 'found') return { facts: factsFromExtraction(outcome.fields), phase: 'found' };
  if (hasReceiptFacts(fromText)) return { facts: fromText, phase: 'found' };
  if (outcome.status === 'unavailable') return { facts: {}, phase: 'unavailable' };
  return { facts: {}, phase: 'none' };
}

function kindOf(name: string, mimeType?: string): ReceiptKind | null {
  if (isPdfDocument(name, mimeType)) return 'pdf';
  if (isImageDocument(name, mimeType) || mimeType?.startsWith('image/')) return 'image';
  return null;
}

/**
 * Starts an item from a receipt. The photo or PDF is kept with the item. The product, the store, the date and
 * the total are filled in when the file can be read. The name can still be changed before the form opens.
 */
export function ReceiptImportScreen() {
  const colors = useTheme();
  const generation = useRef(0);
  const nativeReader = useState(() => deviceRecognizer())[0];
  const webReader = Boolean(getWebView());
  const [pageReader, setPageReader] = useState(!nativeReader && webReader);
  const [file, setFile] = useState<ChosenFile | null>(null);
  const [facts, setFacts] = useState<ReceiptFacts>({});
  const [phase, setPhase] = useState<ReceiptPhase | 'reading' | null>(null);
  const [name, setName] = useState('');
  const [suggestion, setSuggestion] = useState<string | undefined>(undefined);
  const currency = useActiveCurrency();
  const { data: rateOverrides } = useTaxRateOverrides();
  const [taxEdit, setTaxEdit] = useState<{ taxRate: string; priceTax: 'included' | 'extra' | 'hidden' | ''; gstPaid: string } | null>(null);
  const taxSeed = useMemo(() => {
    if (!file || !phase || phase === 'reading') {
      return { taxRate: '', priceTax: '' as const, gstPaid: '' };
    }
    const patch = taxPrefillPatch(
      {
        ...emptyFormValues(),
        currency,
        purchasePrice: facts.price ?? '',
        gstPaid: facts.gst ?? '',
        priceTax: facts.priceTax ?? '',
      },
      rateOverrides ?? {}
    );
    const preset = taxPresetFor(currency);
    return {
      taxRate: patch?.taxRate ?? formatTaxRate(resolvedTaxRate(currency, rateOverrides ?? {})),
      priceTax: patch?.priceTax ?? facts.priceTax ?? (preset.inclusive ? 'included' : 'extra'),
      gstPaid: patch?.gstPaid ?? facts.gst ?? '',
    };
  }, [currency, facts, file, phase, rateOverrides]);
  const taxRate = taxEdit?.taxRate ?? taxSeed.taxRate;
  const priceTax = taxEdit?.priceTax ?? taxSeed.priceTax;
  const gstPaid = taxEdit?.gstPaid ?? taxSeed.gstPaid;

  const accept = (next: ChosenFile) => {
    const token = generation.current + 1;
    generation.current = token;
    setFile(next);
    setFacts({});
    setPhase('reading');
    setSuggestion(undefined);
    setName('');
    setTaxEdit(null);
    const onPhone = !nativeReader || next.kind === 'pdf';
    if (webReader && onPhone) setPageReader(true);
    const recognize = next.kind === 'pdf' ? (webReader ? recognizeReceiptPdf : null) : nativeReader ?? (webReader ? recognizeReceiptPhoto : null);
    void readChosen(next, recognize, onPhone ? WEB_READ_MS : OCR_TIMEOUT_MS).then(
      (result) => {
        if (generation.current !== token) return;
        setFacts(result.facts);
        setPhase(result.phase);
        const draft = itemDraftFromFacts(result.facts);
        setSuggestion(draft.name);
        setName((current) => nameFromReceipt(current, result.facts));
      },
      (error: unknown) => {
        console.warn('Could not read a receipt', error);
        if (generation.current !== token) return;
        setPhase('none');
      }
    );
  };

  const takePhoto = async () => {
    const image = await captureWithFeedback('camera');
    if (!image) return;
    accept({ uri: image.uri, name: image.fileName ?? 'Receipt photo', kind: 'image' });
  };

  const chooseFile = async () => {
    const picked = await pickDocument();
    if (!picked) return;
    const kind = kindOf(picked.name, picked.mimeType);
    if (!kind) return;
    accept({ uri: picked.uri, name: picked.name, kind });
  };

  const continueToItem = () => {
    if (!file || name.trim() === '') return;
    haptics.tap();
    const titled = capitalizeItemName(name);
    const draft = itemDraftFromFacts({ ...facts, ...(gstPaid ? { gst: gstPaid } : {}), ...(priceTax ? { priceTax } : {}) }, titled);
    router.push({
      pathname: '/asset/new',
      params: {
        name: titled,
        receiptUri: file.uri,
        ...(draft.store ? { store: draft.store } : {}),
        ...(draft.purchaseDate ? { purchaseDate: draft.purchaseDate } : {}),
        ...(draft.price ? { price: draft.price } : {}),
        ...(draft.gst ? { gst: draft.gst } : {}),
        ...(draft.priceTax ? { priceTax: draft.priceTax } : {}),
        ...(draft.brand ? { brand: draft.brand } : {}),
        ...(draft.modelNumber ? { modelNumber: draft.modelNumber } : {}),
        ...(draft.serialNumber ? { serialNumber: draft.serialNumber } : {}),
        ...(draft.category ? { category: draft.category } : {}),
        ...(draft.type ? { type: draft.type } : {}),
        ...(draft.warrantyMonths ? { warrantyMonths: draft.warrantyMonths } : {}),
      },
    });
  };

  const rows = receiptFactRows(facts);
  const reading = phase === 'reading';

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {pageReader ? <PlateReader onStatus={() => undefined} /> : null}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          Photograph a receipt, or choose the photo or PDF. The file stays with the item. The store, date and total are filled in when they can be read.
        </Text>

        {file?.kind === 'image' ? (
          <Image
            source={{ uri: file.uri, cacheKey: file.uri }}
            style={[styles.preview, { borderColor: colors.border }]}
            contentFit="contain"
            cachePolicy="memory-disk"
            allowDownscaling
            accessibilityLabel="Receipt photo"
          />
        ) : null}
        {file?.kind === 'pdf' ? (
          <View style={[styles.pdf, { borderColor: colors.border }]}>
            <Text style={[styles.pdfLabel, { color: colors.textMuted }]}>PDF</Text>
            <Text style={[styles.pdfName, { color: colors.text }]}>{file.name}</Text>
          </View>
        ) : null}

        {reading ? (
          <View style={styles.reading}>
            <ActivityIndicator color={colors.textSecondary} />
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {nativeReader && file?.kind !== 'pdf' ? 'Reading the receipt…' : 'Reading the receipt… The first time takes a moment.'}
            </Text>
          </View>
        ) : null}

        {file && phase && phase !== 'reading' ? (
          <View style={styles.facts}>
            {rows.map((row) => (
              <View key={row.label} style={[styles.fact, { borderBottomColor: colors.border }]}>
                <Text style={[styles.factLabel, { color: colors.textMuted }]}>{row.label}</Text>
                <Text style={[styles.factValue, { color: colors.text }]}>{row.value}</Text>
              </View>
            ))}
            <Text style={[styles.note, { color: colors.textSecondary }]}>{receiptReadNote(file.kind, phase)}</Text>
            <PriceTaxFields
              currency={currency}
              price={facts.price}
              taxRegion=""
              onTaxRegion={() => undefined}
              gstPaid={gstPaid}
              onGst={(text) => setTaxEdit({ taxRate, priceTax, gstPaid: text })}
              taxRate={taxRate}
              onTaxRate={(text) => {
                const rate = parseTaxRate(text);
                const next = rate !== null && facts.price ? suggestedTaxAmount(facts.price, priceTax, currency, rate) : null;
                setTaxEdit({ taxRate: text, priceTax, gstPaid: next ?? gstPaid });
              }}
              priceTax={priceTax}
              onTaxMode={(mode) => {
                if (mode === 'hidden') {
                  setTaxEdit({ taxRate, priceTax: mode, gstPaid: '' });
                  return;
                }
                const rate = parseTaxRate(taxRate);
                const next = facts.price ? suggestedTaxAmount(facts.price, mode, currency, rate ?? undefined) : null;
                setTaxEdit({ taxRate, priceTax: mode, gstPaid: next ?? gstPaid });
              }}
              allowRegionChange={false}
              allowHidden={false}
            />
          </View>
        ) : null}

        {file ? (
          <View style={styles.name}>
            <FormField
              label="What did you buy?"
              value={name}
              onChangeText={setName}
              autoCapitalize="sentences"
              autoCorrect
              returnKeyType="done"
            />
            {suggestion && name.trim() === '' ? (
              <Pressable accessibilityRole="button" onPress={() => setName(suggestion)} hitSlop={8}>
                <Text style={[styles.suggestion, { color: colors.text }]}>Use {suggestion}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.actions}>
          {file ? (
            <PrimaryButton label="Continue" onPress={continueToItem} disabled={name.trim() === '' || reading} />
          ) : null}
          <PrimaryButton label="Take a photo" variant={file ? 'secondary' : 'ink'} onPress={() => void takePhoto()} />
          <PrimaryButton label="Choose a photo or PDF" variant="secondary" onPress={() => void chooseFile()} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  intro: { fontFamily: SERIF_FONT, fontSize: 17, lineHeight: 24 },
  preview: { width: '100%', height: 220, borderWidth: StyleSheet.hairlineWidth },
  pdf: { borderWidth: StyleSheet.hairlineWidth, padding: Spacing.three, gap: Spacing.one },
  pdfLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6 },
  pdfName: { fontSize: 16, lineHeight: 22 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  facts: { gap: Spacing.two },
  fact: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.three, paddingVertical: Spacing.two, borderBottomWidth: StyleSheet.hairlineWidth },
  factLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  factValue: { flex: 1, textAlign: 'right', fontSize: 16 },
  note: { fontFamily: SERIF_FONT, fontSize: 15, lineHeight: 22 },
  name: { gap: Spacing.two },
  suggestion: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 0.4 },
  actions: { gap: Spacing.two },
});
