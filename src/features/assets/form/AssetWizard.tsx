import { useEffect, useRef, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';
import { useLedger } from '@/db/hooks';
import { categoryAllowed, categoryChoices, recordChoices } from '@/features/account/accountType';
import { findType } from '@/features/registry/registry';
import { scanDeps } from '@/features/catalog/online/scanDeps';
import { FETCHING_PRODUCT_DETAILS, resolveScan } from '@/features/catalog/online/scanResolution';
import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { photoStatusBadges } from '@/features/capture/vision/photoStatus';
import { usePhotoAssist } from '@/features/capture/vision/usePhotoAssist';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import { ReadLabelButton } from '@/features/capture/extract/ReadLabelButton';
import { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import type { AssetCategory, NewAssetInput } from '@/types/asset';
import { ChoiceChips } from './components/ChoiceChips';
import { DateField } from './components/DateField';
import { FormField } from './components/FormField';
import { LocationField } from './components/LocationField';
import { FormProofMeter } from './components/FormProofMeter';
import { PhotoField, type PhotoFieldHandle } from './components/PhotoField';
import { PriceTaxFields } from './components/PriceTaxFields';
import { ReceiptField } from './components/ReceiptField';
import { SpecsEditor } from './components/SpecsEditor';
import { computeFormProof } from './formProof';
import { applyScanToForm, withStoredScanPhoto } from './applyScanToForm';
import { formErrors, type AssetFormValues, type PriceTaxMode } from './formValues';
import { useAssetForm } from './useAssetForm';
import { WIZARD_STEP_COUNT, WIZARD_TITLES, errorsOnStep, firstStepWithErrors } from './wizardSteps';

const WRONG_CATEGORY = 'That category belongs to the other plan. A Residential plan files household gear. A Commercial plan files business gear.';

const WARRANTY_OPTIONS = [12, 24, 36, 60].map((months) => ({
  value: months,
  label: months % 12 === 0 ? `${months / 12} yr` : `${months} mo`,
}));

interface AssetWizardProps {
  initialValues: AssetFormValues;
  /** Raw scan text. Looked up once after the form opens, without blocking the steps. */
  scanSource?: string;
  /** Text read from the product's printed label in the same scan. Looked up together with `scanSource`. */
  labelText?: string;
  /** Why the scanned label gave nothing usable, when it did not. Shown so a blank field is explained. */
  labelProblem?: string;
  submitLabel: string;
  onSubmit: (input: NewAssetInput) => Promise<void>;
}

/**
 * Add-item flow, one step at a time. Scan values stay in the form while the owner moves
 * back and forward. Save runs only on the last step.
 */
export function AssetWizard({ initialValues, scanSource, labelText, labelProblem, submitLabel, onSubmit }: AssetWizardProps) {
  const colors = useTheme();
  const db = useSQLiteContext();
  const account = useLedger();
  const commercial = account === 'business';
  const keptCategory = categoryAllowed(account, initialValues.category, '') ? initialValues.category : '';
  const form = useAssetForm(initialValues);
  const { values, errors, setValue, setErrors, validate } = form;
  const extraction = useFormExtraction(form, commercial);
  const assist = usePhotoAssist(
    form,
    categoryChoices(account, keptCategory).map((choice) => choice.value)
  );
  const photoRef = useRef<PhotoFieldHandle>(null);
  const [step, setStep] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [resolvedScan, setResolvedScan] = useState<string | null>(null);
  /** Why the last scan's label gave nothing usable. Replaced by each later scan, and gone once a label reads. */
  const [scanProblem, setScanProblem] = useState<string | null>(labelProblem?.trim() || null);
  const printedLabel = labelText?.trim() ?? '';
  const scanKey = `${scanSource?.trim() ?? ''}\n${printedLabel}`.trim();
  const isResolving = scanKey !== '' && resolvedScan !== scanKey;
  const fetchGeneration = useRef(0);
  const formRef = useRef(form);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    formRef.current = form;
  });

  useEffect(() => {
    const raw = scanSource?.trim() ?? '';
    if (scanKey === '') return;
    let cancelled = false;
    // The code's own fields, and what the label printed, are already in the form. This only fills what a lookup can add.
    void resolveScan(raw, scanDeps(db), printedLabel)
      .then((resolved) => withStoredScanPhoto(resolved))
      .then((resolved) => {
        if (!cancelled) applyScanToForm(formRef.current, resolved, account, keptCategory);
      })
      .finally(() => {
        if (!cancelled) setResolvedScan(scanKey);
      });
    return () => {
      cancelled = true;
    };
  }, [scanSource, scanKey, printedLabel, db, account, keptCategory]);
  // What the scan has put in the form. Brand, model and serial live on a later step, so without this the first
  // step shows only a name and looks as if the rest was lost.
  const fromScan = scanKey === '' ? '' : [values.brand, values.modelNumber, values.serialNumber].map((part) => part.trim()).filter(Boolean).join(' · ');
  const proof = computeFormProof(values);
  const last = step === WIZARD_STEP_COUNT - 1;
  const warrantyMonths = WARRANTY_OPTIONS.find(
    (option) => addMonthsIso(values.purchaseDate, option.value) === values.warrantyEndDate
  )?.value;

  const chooseCategory = (category: AssetCategory) => {
    assist.lockCategory();
    setValue('category', category);
    if (values.location.trim() === '') setValue('location', DEFAULT_LOCATIONS[category]);
  };

  const chooseTax = (mode: PriceTaxMode) => {
    setValue('priceTax', mode);
    if (mode === 'hidden') setValue('gstPaid', '');
  };

  const goNext = () => {
    if (step === 0) photoRef.current?.commitPending();
    const stepErrors = errorsOnStep(formErrors(values), step);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((current) => Math.min(current + 1, WIZARD_STEP_COUNT - 1));
  };

  const save = async () => {
    const found = formErrors(values);
    const earlier = firstStepWithErrors(found);
    if (earlier !== undefined) {
      setErrors(found);
      setStep(earlier);
      return;
    }
    const input = validate();
    if (!input) return;
    const chosenType = findType(input.itemType);
    if (chosenType && !categoryAllowed(account, chosenType.category, keptCategory)) input.itemType = undefined;
    if (!categoryAllowed(account, input.category, keptCategory)) {
      Alert.alert('Category stays on this plan', WRONG_CATEGORY);
      return;
    }
    if (!commercial) {
      input.priceTax = undefined;
      input.gstPaid = undefined;
    }
    setIsSaving(true);
    try {
      await onSubmit(input);
    } catch (error) {
      Alert.alert('Could not save', error instanceof Error ? error.message : String(error));
      setIsSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        key={step}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        <View style={styles.heading}>
          <Text style={[styles.kicker, { color: colors.textSecondary }]}>
            Step {step + 1} of {WIZARD_STEP_COUNT}
          </Text>
          <Text style={[styles.title, { color: colors.text }]}>{WIZARD_TITLES[step]}</Text>
        </View>
        {step === 0 ? (
          <View style={styles.block}>
            <PhotoField
              ref={photoRef}
              uri={values.photoUri}
              onChange={(uri) => {
                setValue('photoUri', uri);
                assist.readPhoto(uri);
              }}
              error={errors.photoUri}
              loading={isResolving || isFetching || assist.reading}
              badges={photoStatusBadges({
                reading: assist.reading,
                categorySuggested: assist.categoryNote !== null,
                nameSuggested: assist.nameSuggested,
                ocr: assist.ocrNote,
              })}
            />
            <FormField
              label="Name"
              value={values.name}
              onChangeText={(text) => {
                assist.lockName();
                setValue('name', text);
                assist.suggestFromName(text);
              }}
              error={errors.name}
            />
            {assist.nameNote ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{assist.nameNote}</Text> : null}
            {scanProblem ? <Text style={[styles.hint, { color: colors.tones.danger.foreground }]}>{scanProblem}</Text> : null}
            {fromScan ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Brand, model & serial so far: {fromScan}. Review them under Brand, model & source.
              </Text>
            ) : null}
          </View>
        ) : null}
        {step === 1 ? (
          <View style={styles.block}>
            {assist.categoryNote ? (
              <Text style={[styles.hint, { color: colors.accent }]}>{assist.categoryNote}</Text>
            ) : assist.reading ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>Checking the photo. Pick a category if you already know it.</Text>
            ) : (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>Choose the one that fits. You can change it any time.</Text>
            )}
            <ChoiceChips
              options={categoryChoices(account, keptCategory)}
              selected={values.category === '' ? undefined : values.category}
              onSelect={chooseCategory}
            />
            {errors.category ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{errors.category}</Text> : null}
          </View>
        ) : null}
        {step === 2 ? (
          <View style={styles.block}>
            <PriceTaxFields
              currency={values.currency}
              price={values.purchasePrice}
              onPrice={(text) => setValue('purchasePrice', text)}
              priceError={errors.purchasePrice}
              gstPaid={values.gstPaid}
              onGst={(text) => setValue('gstPaid', text)}
              gstError={errors.gstPaid}
              priceTax={values.priceTax}
              showTax={commercial}
              onTaxMode={chooseTax}
            />
            <FormField
              label="Purchased from (optional)"
              value={values.store}
              onChangeText={(text) => setValue('store', text)}
              autoCapitalize="words"
            />
            <ChoiceChips options={recordChoices(account, initialValues.recordClass)} selected={values.recordClass} onSelect={(record) => setValue('recordClass', record)} />
            {values.recordClass === 'work' ? (
              <FormField
                label="Work use (%)"
                value={values.workUsePct}
                onChangeText={(text) => setValue('workUsePct', text)}
                error={errors.workUsePct}
                keyboardType="number-pad"
              />
            ) : null}
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Your own label for filing this record. Regista does not assess tax treatment; confirm with your accountant.
            </Text>
          </View>
        ) : null}
        {step === 3 ? (
          <View style={styles.block}>
            <DateField label="Purchase date" value={values.purchaseDate} onChange={(date) => setValue('purchaseDate', date)} error={errors.purchaseDate} />
            <LocationField
              accountType={account}
              currency={values.currency}
              value={values.location}
              onChange={(place) => setValue('location', place)}
              error={errors.location}
            />
          </View>
        ) : null}
        {step === 4 ? (
          <View style={styles.block}>
            <FormField label="Brand" value={values.brand} onChangeText={(text) => setValue('brand', text)} />
            <FormField label="Model number" value={values.modelNumber} onChangeText={(text) => setValue('modelNumber', text)} autoCapitalize="characters" />
            <FormField
              label="Serial number"
              value={values.serialNumber}
              onChangeText={(text) => setValue('serialNumber', text)}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <PrimaryButton label="Scan barcode or QR" variant="secondary" onPress={() => setIsScanning(true)} />
            {scanProblem ? <Text style={[styles.hint, { color: colors.tones.danger.foreground }]}>{scanProblem}</Text> : null}
            <ReadLabelButton onPhoto={extraction.readLabel} />
            <FormExtractionNotice extraction={extraction} kind="label" />
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Specs and setup steps appear here only when the code or the page listed them. Add any the scan missed.
            </Text>
            <SpecsEditor rows={values.specs} onChange={(rows) => setValue('specs', rows)} />
            <FormField
              label="Setup guide (optional)"
              value={values.serviceNotes}
              onChangeText={(text) => setValue('serviceNotes', text)}
              multiline
            />
            <FormField
              label="Service every (days, optional)"
              value={values.maintenanceIntervalDays}
              onChangeText={(text) => setValue('maintenanceIntervalDays', text)}
              error={errors.maintenanceIntervalDays}
              keyboardType="number-pad"
            />
          </View>
        ) : null}
        {step === 5 ? (
          <View style={styles.block}>
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              The end date starts one year after the purchase date, unless the code named a different term. Match it to the card.
            </Text>
            <FormField
              label="Provider (optional)"
              value={values.warrantyProvider}
              onChangeText={(text) => setValue('warrantyProvider', text)}
            />
            <ChoiceChips
              options={WARRANTY_OPTIONS}
              selected={warrantyMonths}
              onSelect={(months) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, months))}
            />
            <DateField
              label="Warranty ends"
              value={values.warrantyEndDate}
              onChange={(date) => setValue('warrantyEndDate', date)}
              error={errors.warrantyEndDate}
            />
            <View style={styles.extended}>
              <View style={styles.extendedText}>
                <Text style={[styles.extendedTitle, { color: colors.text }]}>Extended warranty</Text>
                <Text style={[styles.hint, { color: colors.textSecondary }]}>
                  Turn this on only if you bought extra cover. Regista does not look one up.
                </Text>
              </View>
              <Switch
                accessibilityLabel="Extended warranty"
                value={values.extendedWarranty}
                onValueChange={(on) => {
                  setValue('extendedWarranty', on);
                  if (!on) setValue('extendedWarrantyNote', '');
                }}
                trackColor={{ true: colors.accent }}
              />
            </View>
            {values.extendedWarranty ? (
              <FormField
                label="Extended warranty details"
                value={values.extendedWarrantyNote}
                onChangeText={(text) => setValue('extendedWarrantyNote', text)}
                multiline
              />
            ) : null}
          </View>
        ) : null}
        {step === 6 ? (
          <View style={styles.block}>
            <FormProofMeter proof={proof} />
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Photograph the receipt and the warranty card, or skip them and add both later.
            </Text>
            <ReceiptField
              uri={values.receiptUri}
              onChange={(uri) => {
                setValue('receiptUri', uri);
                extraction.readReceipt(uri);
              }}
            />
            <FormExtractionNotice extraction={extraction} kind="receipt" />
            <ReceiptField
              uri={values.warrantyCardUri}
              onChange={(uri) => setValue('warrantyCardUri', uri)}
              subject="Warranty card"
              emptyHint="Add the warranty card. A receipt and a warranty card together make the item Verified."
              filledHint="Warranty card attached. It is also saved in your Vault."
              captureLabel="Scan warranty card"
            />
          </View>
        ) : null}
      </ScrollView>
      <View
        style={[
          styles.footer,
          { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.three) },
        ]}>
        {step > 0 ? (
          <PrimaryButton label="Back" variant="secondary" onPress={() => setStep((current) => current - 1)} style={styles.footerButton} />
        ) : null}
        <PrimaryButton
          label={last ? submitLabel : 'Next'}
          onPress={last ? save : goNext}
          loading={isSaving}
          style={styles.footerButton}
        />
      </View>
      <SerialScanModal
        visible={isScanning}
        busy={isFetching}
        hint={isFetching ? FETCHING_PRODUCT_DETAILS : 'Point at the barcode or QR code'}
        onClose={() => {
          fetchGeneration.current += 1;
          setIsFetching(false);
          setIsScanning(false);
        }}
        readLabel
        onScan={(raw, label, problem) => {
          const text = raw.trim();
          if (text === '' && !label?.trim()) return;
          const generation = fetchGeneration.current + 1;
          fetchGeneration.current = generation;
          setScanProblem(problem ?? null);
          setIsFetching(true);
          void resolveScan(text, scanDeps(db), label)
            .then((resolved) => withStoredScanPhoto(resolved))
            .then((resolved) => {
              if (fetchGeneration.current !== generation) return;
              setIsFetching(false);
              applyScanToForm(form, resolved, account, keptCategory);
              setIsScanning(false);
            })
            .catch(() => {
              if (fetchGeneration.current !== generation) return;
              setIsFetching(false);
              setIsScanning(false);
            });
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.four },
  heading: { gap: Spacing.one },
  kicker: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase' },
  title: { fontFamily: HEADING_FONT, fontSize: 28, lineHeight: 34 },
  block: { gap: Spacing.four },
  hint: { fontSize: 13, lineHeight: 18 },
  error: { fontSize: 12 },
  extended: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  extendedText: { flex: 1, gap: Spacing.one },
  extendedTitle: { fontSize: 16 },
  footer: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerButton: { flex: 1 },
});
