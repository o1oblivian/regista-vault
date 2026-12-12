import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AssetPhoto } from '@/components/AssetPhoto';
import { InfoRow } from '@/components/InfoRow';
import { PrimaryButton } from '@/components/primary-button';
import { ScanSweep } from '@/components/ScanSweep';
import { useCaptureSweep } from '@/components/useCaptureSweep';
import { ThemedView } from '@/components/themed-view';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { HEADING_FONT, LABEL_FONT, SERIF_FONT, Spacing, useTheme } from '@/core/theme';
import { useLedger } from '@/db/hooks';
import { categoryChoices } from '@/features/account/accountType';
import { setRemindersEnabled } from '@/db/repositories/preferences';
import { confidentCategory } from '@/features/assets/categorySuggestions';
import { CategoryPicker } from '@/features/assets/form/components/CategoryPicker';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { useCategorySuggestions } from '@/features/assets/form/useCategorySuggestions';
import { DateField } from '@/features/assets/form/components/DateField';
import { acquireImage } from '@/features/media/acquireImage';
import { areRemindersSupported } from '@/features/reminders/notificationsModule';
import { WARRANTY_LEAD_DAYS } from '@/features/reminders/reminderPlan';
import { requestReminderPermission } from '@/features/reminders/scheduler';
import { addMonthsIso, formatShortDate, todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';
import { findProductPhotoOnline } from '@/features/catalog/online/products';
import { inferSpec } from '@/features/catalog/logic/specHeuristics';
import { productPhotoQuery } from '@/services/productCatalogSearch';

import { CATEGORY_LABELS } from '@/features/assets/categories';
import type { AssetCategory } from '@/types/asset';

import { fieldLabels } from '@/features/capture/extract/applyExtraction';
import { ExtractionNotice } from '@/features/capture/extract/ExtractionNotice';
import type { ExtractedFields } from '@/features/capture/extract/parseDocumentText';
import { useExtraction } from '@/features/capture/extract/useExtraction';

import type { AddDraft } from './draft';
import { choosePhoto } from './photoChoice';
import { paramsFromReading } from './readingParams';

/** What the scan or search found, passed along as route params (so every value is a string). */
export type GuidedParams = AddDraft & {
  /** The barcode that was scanned. */
  barcode?: string;
  /** One line saying who gives the warranty, when the manufacturer's term is known. */
  warrantyNote?: string;
  /** Read from a QR code on the plate, and written onto the item when it is saved. */
  serialNumber?: string;
};

const STEPS = ['Product', 'Receipt', 'Warranty', 'Reminders'] as const;
const WARRANTY_CHOICES = [12, 24, 36, 60, 120];
const SERVICE_CHOICES = [3, 6, 12, 24];

function monthsLabel(months: number): string {
  if (months % 12 === 0) return months === 12 ? '1 year' : `${months / 12} years`;
  return `${months} months`;
}

/** The listed length closest to `months`, so a suggestion like 14 months still lands on a chip. */
function nearest(months: number, choices: readonly number[]): number {
  return choices.reduce((best, choice) => (Math.abs(choice - months) < Math.abs(best - months) ? choice : best));
}

function leadText(days: readonly number[]): string {
  return days.map((day) => (day === 14 ? '2 weeks' : `${day} days`)).join(' and ');
}

interface GuidedAddProps {
  params: GuidedParams;
}

/**
 * The path a product takes into the portfolio: confirm what it is, photograph the receipt, give the warranty
 * (a photo of the card, or just how long it lasts), set the reminders, and only then the details form where it
 * is saved. The documents and dates are what make a record worth having, so they are asked for up front
 * instead of being left for "later".
 */
export function GuidedAdd({ params }: GuidedAddProps) {
  const colors = useTheme();
  const db = useSQLiteContext();
  const [step, setStep] = useState(0);
  const [receiptUri, setReceiptUri] = useState('');
  const [warrantyCardUri, setWarrantyCardUri] = useState('');
  const [isFinishing, setIsFinishing] = useState(false);
  const ledger = useLedger();
  const categoryOptions = categoryChoices(ledger, '');
  const allowedCategories = categoryOptions.map((option) => option.value);
  // The search result's own category, else a clear one read from its name, else the first on the list. The owner can
  // change it with suggestions shown, so the first on the list is only the last resort.
  const [category, setCategory] = useState<AssetCategory>(
    () =>
      categoryOptions.find((option) => option.value === params.category)?.value ??
      confidentCategory({ name: params.name ?? '', brand: params.brand, modelNumber: params.modelNumber }, allowedCategories)?.category ??
      categoryOptions[0].value
  );
  const suggestions = useCategorySuggestions({
    name: params.name ?? '',
    brand: params.brand ?? '',
    modelNumber: params.modelNumber ?? '',
    allowed: allowedCategories,
  });
  const [isChangingCategory, setIsChangingCategory] = useState(false);

  // The photo is the search result's own when it has one. Otherwise one lookup by brand and model finds a picture whose
  // title is about this product and that has been fetched and checked. A picture that will not load is dropped. When
  // nothing is left, the stand-in for the chosen category is shown with a label, so the card is never blank or wrong.
  const resultPhoto = params.photoIsStandIn === '1' ? undefined : params.photo;
  const [failedPhotos, setFailedPhotos] = useState<readonly string[]>([]);
  const resultPhotoWorks = Boolean(resultPhoto) && !failedPhotos.includes(resultPhoto as string);
  const photoQuery = productPhotoQuery(params.name ?? '', params.brand, params.modelNumber);
  const [foundPhoto, setFoundPhoto] = useState('');
  useEffect(() => {
    if (resultPhotoWorks || photoQuery === '') return undefined;
    let current = true;
    void findProductPhotoOnline(photoQuery).then((uri) => {
      if (current && uri) setFoundPhoto(uri);
    });
    return () => {
      current = false;
    };
  }, [resultPhotoWorks, photoQuery]);
  const standIn = useMemo(() => inferSpec(params.name ?? '', category).spec.imageUrl || undefined, [params.name, category]);
  const chosenPhoto = choosePhoto({ own: [foundPhoto, resultPhoto], standIn, failed: failedPhotos });
  const photo = chosenPhoto?.uri;
  const photoIsStandIn = chosenPhoto?.isStandIn ?? false;

  const suggestedMonths = Number(params.warrantyMonths) > 0 ? Number(params.warrantyMonths) : 12;
  const [warrantyMonths, setWarrantyMonths] = useState(suggestedMonths);
  const warrantyOptions = [...new Set([...WARRANTY_CHOICES, suggestedMonths])]
    .sort((a, b) => a - b)
    .map((value) => ({ value, label: monthsLabel(value) }));

  const suggestedServiceDays = Number(params.serviceDays) > 0 ? Number(params.serviceDays) : 0;
  const needsService = suggestedServiceDays > 0;
  // Whether the item needs servicing is the owner's call; the category only suggests the answer.
  const [serviceOn, setServiceOn] = useState(needsService);
  const [serviceMonths, setServiceMonths] = useState(
    needsService ? nearest(suggestedServiceDays / 30.4, SERVICE_CHOICES) : 12
  );
  /** A date picked on the calendar. Empty means: use today plus the chosen interval. */
  const [pickedServiceDate, setPickedServiceDate] = useState('');
  const serviceDate = pickedServiceDate || addMonthsIso(todayIso(), serviceMonths);
  const serviceDateIsPast = serviceDate < todayIso();
  const serviceOptions = SERVICE_CHOICES.map((value) => ({ value, label: `Every ${monthsLabel(value)}` }));
  const needsOptions = [
    { value: 1, label: 'Yes, it needs servicing' },
    { value: 0, label: 'No' },
  ];

  const remindersSupported = areRemindersSupported();
  const [remind, setRemind] = useState(remindersSupported);

  const capture = async (title: string, set: (uri: string) => void) => {
    const image = await acquireImage(title, { quality: 0.9 });
    if (image) {
      haptics.success();
      set(image.uri);
    }
  };

  /** What the phone read off the receipt. It rides along to the form, where every value can still be changed. */
  const [readFields, setReadFields] = useState<ExtractedFields | null>(null);
  const extraction = useExtraction();
  const captureReceiptPhoto = () =>
    void capture('Receipt or invoice', (uri) => {
      setReceiptUri(uri);
      setReadFields(null);
      void extraction.run(uri, 'receipt', (fields) => {
        setReadFields(fields);
        return { patch: {}, undo: {}, filled: fieldLabels(fields) };
      });
    });

  const finish = async () => {
    setIsFinishing(true);
    try {
      if (remind && remindersSupported) {
        if (await requestReminderPermission()) {
          await setRemindersEnabled(db, true);
        } else {
          Alert.alert('Notifications are off', 'Reminders are not on yet. You can allow notifications for Regista in your phone settings, then turn reminders on in Settings.');
        }
      }
    } catch {
      // Reminders are a convenience: a failure here must not stop the item from being added.
    }

    // The photo saved is the one on screen, whatever the search first said: it may have been replaced or failed to load.
    const { barcode: _barcode, warrantyNote: _note, photoIsStandIn: _standIn, photo: _shown, ...draft } = params;
    if (serviceOn && serviceDateIsPast) {
      Alert.alert('Pick a future date', 'The first service date has already passed, so no reminder could fire. Choose a date from today onward.');
      setIsFinishing(false);
      return;
    }
    const service = serviceOn;
    router.replace({
      pathname: '/asset/new',
      params: {
        ...draft,
        ...(photo ? { photo } : {}),
        category,
        warrantyMonths: String(warrantyMonths),
        serviceDays: service ? String(Math.round((serviceMonths * 365) / 12)) : '0',
        serviceTask: service ? (params.serviceTask ?? '') : '',
        ...(service ? { nextService: serviceDate } : {}),
        ...(receiptUri ? { receiptUri } : {}),
        ...(warrantyCardUri ? { warrantyCardUri } : {}),
        ...paramsFromReading(readFields, draft),
      },
    });
  };

  const skipReceipt = () =>
    Alert.alert(
      'Skip the receipt?',
      'Without it this item will show as missing proof, and a claim or resale is harder. You can add it later from the item.',
      [
        { text: 'Go back', style: 'cancel' },
        { text: 'Skip for now', style: 'destructive', onPress: () => setStep(2) },
      ]
    );

  const next = () => setStep((current) => Math.min(current + 1, STEPS.length - 1));
  const warrantyEnds = formatShortDate(addMonthsIso(todayIso(), warrantyMonths));

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.progress} accessibilityLabel={`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}>
          {STEPS.map((label, index) => (
            <View key={label} style={styles.progressCell}>
              <View style={[styles.bar, { backgroundColor: index <= step ? colors.accent : colors.border }]} />
              <Text style={[styles.progressLabel, { color: index === step ? colors.text : colors.textMuted }]}>
                {String(index + 1).padStart(2, '0')} {label}
              </Text>
            </View>
          ))}
        </View>

        {step === 0 ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Is this your product?</Text>
            {photo ? (
              <View style={styles.heroFrame}>
                <Image
                  source={{ uri: photo }}
                  style={[styles.hero, { backgroundColor: colors.backgroundElement }]}
                  contentFit="contain"
                  accessibilityLabel={photoIsStandIn ? `Stand-in image for ${params.name ?? 'the product'}` : `Photo of ${params.name ?? 'the product'}`}
                  onError={() => setFailedPhotos((earlier) => (earlier.includes(photo) ? earlier : [...earlier, photo]))}
                />
                {photoIsStandIn ? (
                  <Text style={[styles.standIn, { color: colors.textMuted }]}>Stand-in image, not your exact model</Text>
                ) : null}
              </View>
            ) : null}
            <Text style={[styles.name, { color: colors.text }]}>{params.name}</Text>
            <View style={styles.facts}>
              {params.brand ? <InfoRow label="Brand" value={params.brand} /> : null}
              {params.modelNumber ? <InfoRow label="Model" value={params.modelNumber} /> : null}
              <InfoRow label="Category" value={CATEGORY_LABELS[category]} />
              <InfoRow label="Warranty" value={monthsLabel(suggestedMonths)} />
              {params.barcode ? <InfoRow label="Barcode" value={params.barcode} /> : null}
            </View>
            <Pressable accessibilityRole="button" onPress={() => setIsChangingCategory((open) => !open)} hitSlop={LINK_HIT_SLOP}>
              <Text style={[styles.note, { color: colors.accent }]}>
                {isChangingCategory ? 'Done' : 'Not the right category? Change it'}
              </Text>
            </Pressable>
            {isChangingCategory ? (
              <CategoryPicker
                options={categoryOptions}
                selected={category}
                onSelect={setCategory}
                suggestions={suggestions}
              />
            ) : null}
            <Text style={[styles.note, { color: colors.textMuted }]}>
              {params.warrantyNote
                ? `${params.warrantyNote} Your warranty card confirms the exact term.`
                : 'The warranty is the usual length for this kind of product. You can change it in a moment.'}
            </Text>
            <PrimaryButton label="Yes, continue" onPress={next} />
            <PrimaryButton label="Not this one" variant="secondary" onPress={() => router.back()} />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Add your receipt</Text>
            <Text style={[styles.why, { color: colors.textSecondary }]}>
              Your receipt proves when you bought it, which starts the warranty clock. It is the first thing a claim or a buyer asks for.
            </Text>
            <DocumentFrame label="Receipt or invoice" uri={receiptUri} onCapture={captureReceiptPhoto} />
            {receiptUri ? (
              <ExtractionNotice
                state={extraction.state}
                subject="receipt"
                photoSaved
                onUndo={() => {
                  setReadFields(null);
                  extraction.reset();
                }}
                onDismiss={extraction.reset}
              />
            ) : null}
            {receiptUri ? (
              <>
                <PrimaryButton label="Continue" onPress={next} />
                <PrimaryButton label="Retake or replace" variant="secondary" onPress={captureReceiptPhoto} />
              </>
            ) : (
              <>
                <PrimaryButton label="Scan or choose receipt" onPress={captureReceiptPhoto} />
                <Pressable accessibilityRole="button" onPress={skipReceipt} style={styles.skip}>
                  <Text style={[styles.skipText, { color: colors.textMuted }]}>I don’t have it right now</Text>
                </Pressable>
              </>
            )}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>How long is the warranty?</Text>
            <Text style={[styles.why, { color: colors.textSecondary }]}>
              {params.warrantyNote
                ? `${params.warrantyNote} Pick the length on your card or order.`
                : 'Pick the length on your warranty card or order, or photograph the card below.'}
            </Text>
            <ChoiceChips options={warrantyOptions} selected={warrantyMonths} onSelect={setWarrantyMonths} />
            <Text style={[styles.note, { color: colors.textMuted }]}>
              {`Suggested: ${monthsLabel(suggestedMonths)}. It ends around ${warrantyEnds} if you bought it today; the exact date comes from your purchase date.`}
            </Text>
            <DocumentFrame
              label="Warranty card"
              uri={warrantyCardUri}
              onCapture={() => void capture('Warranty card', setWarrantyCardUri)}
            />
            <PrimaryButton
              label={warrantyCardUri ? 'Continue' : 'Photograph the warranty card'}
              onPress={warrantyCardUri ? next : () => void capture('Warranty card', setWarrantyCardUri)}
            />
            {warrantyCardUri ? null : <PrimaryButton label={`Continue with ${monthsLabel(warrantyMonths)}, no card`} variant="secondary" onPress={next} />}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={[styles.title, { color: colors.text }]}>Set your reminders</Text>
            <Text style={[styles.why, { color: colors.textSecondary }]}>
              {`Warranty: ${monthsLabel(warrantyMonths)}. You will be reminded ${leadText(WARRANTY_LEAD_DAYS)} before it ends, so there is still time to claim.`}
            </Text>

            <Text style={[styles.heading, { color: colors.text }]}>Does this item need servicing?</Text>
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              {needsService
                ? `${params.serviceTask ?? 'Servicing'} is usual for this kind of item, but you decide.`
                : 'Say yes for anything with a regular service, such as a car, a watch or an appliance.'}
            </Text>
            <ChoiceChips options={needsOptions} selected={serviceOn ? 1 : 0} onSelect={(value) => setServiceOn(value === 1)} />

            {serviceOn ? (
              <>
                <Text style={[styles.note, { color: colors.textSecondary }]}>How often is it serviced?</Text>
                <ChoiceChips
                  options={serviceOptions}
                  selected={serviceMonths}
                  onSelect={(value) => {
                    setServiceMonths(value);
                    setPickedServiceDate('');
                  }}
                />
                <DateField label="Next service date (pick from the calendar)" value={serviceDate} onChange={(iso) => setPickedServiceDate(iso)} />
                <Text style={[styles.note, { color: serviceDateIsPast ? colors.tones.danger.foreground : colors.textMuted }]}>
                  {serviceDateIsPast
                    ? 'That date has passed. Pick a date from today onward.'
                    : `First service ${formatShortDate(serviceDate)}. You will be reminded 3 days before and on the day, then every ${monthsLabel(serviceMonths)}.`}
                </Text>
              </>
            ) : (
              <Text style={[styles.note, { color: colors.textMuted }]}>No service reminders for this item.</Text>
            )}

            {remindersSupported ? (
              <View style={[styles.switchRow, { borderColor: colors.borderSubtle }]}>
                <View style={styles.switchText}>
                  <Text style={[styles.heading, { color: colors.text }]}>Remind me</Text>
                  <Text style={[styles.note, { color: colors.textSecondary }]}>
                    Notifications from this phone only. Change it any time in Settings.
                  </Text>
                </View>
                <Switch value={remind} onValueChange={setRemind} trackColor={{ true: colors.accent }} accessibilityLabel="Remind me" />
              </View>
            ) : (
              <Text style={[styles.note, { color: colors.textMuted }]}>
                This version of the app cannot show notifications, so the dates are saved but no alerts will fire.
              </Text>
            )}
            <PrimaryButton label="Review and add to portfolio" onPress={() => void finish()} loading={isFinishing} />
          </>
        ) : null}
      </ScrollView>
    </ThemedView>
  );
}

function DocumentFrame({ label, uri, onCapture }: { label: string; uri: string; onCapture: () => void }) {
  const colors = useTheme();
  const sweep = useCaptureSweep(uri);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uri ? `Replace ${label}` : `Add ${label}`}
      onPress={onCapture}
      style={[styles.frame, { borderColor: colors.borderSubtle }]}>
      <AssetPhoto uri={uri || undefined} style={styles.frameImage} accessibilityLabel={`${label} preview`} />
      <ScanSweep active={sweep} passes={1} trigger={uri} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  progress: { flexDirection: 'row', gap: Spacing.two },
  progressCell: { flex: 1, gap: 6 },
  bar: { height: 3 },
  progressLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  title: { fontFamily: HEADING_FONT, fontSize: 24, lineHeight: 30, marginTop: Spacing.two },
  heading: { fontSize: 16, fontWeight: '600' },
  why: { fontFamily: SERIF_FONT, fontSize: 17, lineHeight: 25 },
  heroFrame: { gap: 6 },
  hero: { width: '100%', height: 220 },
  standIn: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  name: { fontSize: 18, fontWeight: '600', lineHeight: 24 },
  facts: { gap: 10 },
  note: { fontSize: 13, lineHeight: 18 },
  frame: { width: '100%', aspectRatio: 4 / 3, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  frameImage: { ...StyleSheet.absoluteFill },
  skip: { alignItems: 'center', paddingVertical: Spacing.two },
  skipText: { fontSize: 14, textDecorationLine: 'underline' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  switchText: { flex: 1, gap: 2 },
});
