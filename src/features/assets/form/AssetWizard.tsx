import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';
import { useLedger } from '@/db/hooks';
import { categoryAllowed, categoryChoices, recordChoices } from '@/features/account/accountType';
import { findType } from '@/features/registry/registry';
import { keptLocalPhoto, standInFor, takePendingFormPhoto } from '@/features/add/itemPhoto';
import { categoryStandInImage } from '@/features/add/photoChoice';
import { scanDeps } from '@/features/catalog/online/scanDeps';
import { resolveScan, type CodeLookup, type ResolvedScan } from '@/features/catalog/online/scanResolution';
import { productPageUrl, searchHint } from '@/features/catalog/online/scanWebFallback';
import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { scanNotice } from '@/features/intake/readLabel';
import { labelOcrAvailable } from '@/features/intake/sampleLabel';
import { photoStatusBadges } from '@/features/capture/vision/photoStatus';
import { usePhotoAssist } from '@/features/capture/vision/usePhotoAssist';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import { PlateFieldNote, usePlateNumber } from '@/features/capture/extract/usePlateNumber';
import type { AssetCategory, NewAssetInput } from '@/types/asset';
import { categoryFieldsFor, mergeSpecRows, otherSpecRows, withSpecValue } from '@/features/assets/categoryFields';
import { AddItemPreview } from './components/AddItemPreview';
import { CategoryDetails } from './components/CategoryDetails';
import { LabelCodeChips, type LabelCodeField } from './components/LabelCodeChips';
import { CategoryPicker } from './components/CategoryPicker';
import { ChoiceChips } from './components/ChoiceChips';
import { ClaimFields } from './components/ClaimFields';
import { DateField } from './components/DateField';
import { FilingField } from './components/FilingField';
import { FormField } from './components/FormField';
import { LocationField } from './components/LocationField';
import { FormProofMeter } from './components/FormProofMeter';
import { PhotoField, type PhotoFieldHandle } from './components/PhotoField';
import { PriceTaxFields } from './components/PriceTaxFields';
import { ReceiptField } from './components/ReceiptField';
import { SpecsEditor } from './components/SpecsEditor';
import { computeFormProof } from './formProof';
import { formTaxCode, purchasedFromInfo } from './fieldInfo';
import { applyScanToForm, withStoredScanPhoto } from './applyScanToForm';
import { formErrors, newSpecRow, type AssetFormValues, type PriceTaxMode } from './formValues';
import { useAssetForm } from './useAssetForm';
import { useCategorySuggestions } from './useCategorySuggestions';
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
  submitLabel: string;
  onSubmit: (input: NewAssetInput) => Promise<void>;
}

/**
 * Add-item flow, one step at a time. Scan values stay in the form while the owner moves
 * back and forward. Save runs only on the last step.
 */
export function AssetWizard({ initialValues, scanSource, labelText, submitLabel, onSubmit }: AssetWizardProps) {
  const colors = useTheme();
  const db = useSQLiteContext();
  const account = useLedger();
  const commercial = account === 'business';
  const keptCategory = categoryAllowed(account, initialValues.category, '') ? initialValues.category : '';
  const form = useAssetForm(initialValues);
  const { values, errors, setValue, setErrors, validate } = form;
  const extraction = useFormExtraction(form);
  const plate = usePlateNumber((field, value) => setValue(field, value));
  /** What the filing chips show. A Commercial plan has one choice, Work, which stands until the owner leaves the step. */
  const filedAs = values.recordClass === '' && commercial ? 'work' : values.recordClass;
  const categoryOptions = categoryChoices(account, keptCategory);
  const allowedCategories = categoryOptions.map((choice) => choice.value);
  const assist = usePhotoAssist(form, allowedCategories);
  const photoRef = useRef<PhotoFieldHandle>(null);
  const [step, setStep] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [resolvedScan, setResolvedScan] = useState<string | null>(null);
  /** What the catalogs said about the code the form was opened with, once its lookup has finished. */
  const [routeLookup, setRouteLookup] = useState<{ key: string; lookup?: CodeLookup; hint?: ResolvedScan['categoryHint'] } | null>(null);
  const printedLabel = labelText?.trim() ?? '';
  const scanKey = `${scanSource?.trim() ?? ''}\n${printedLabel}`.trim();
  const isResolving = scanKey !== '' && resolvedScan !== scanKey;
  const formRef = useRef(form);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    formRef.current = form;
  });

  useFocusEffect(
    useCallback(() => {
      const uri = takePendingFormPhoto();
      if (uri) formRef.current.setValue('photoUri', uri);
    }, [])
  );

  useEffect(() => {
    const raw = scanSource?.trim() ?? '';
    if (scanKey === '') return;
    let cancelled = false;
    // The code's own fields, and what the label printed, are already in the form. This only fills what a lookup can add.
    void resolveScan(raw, scanDeps(db), printedLabel)
      .then((resolved) => withStoredScanPhoto(resolved))
      .then((resolved) => {
        if (cancelled) return;
        const local = formRef.current.current().photoUri;
        applyScanToForm(formRef.current, resolved, account, keptCategory);
        // A photo the person cropped is already on the phone. The lookup must not swap it for a catalog image or clear it.
        const kept = keptLocalPhoto(local);
        if (kept) formRef.current.setValue('photoUri', kept);
        setRouteLookup({ key: scanKey, lookup: resolved.lookup, hint: resolved.categoryHint });
      })
      .finally(() => {
        if (!cancelled) setResolvedScan(scanKey);
      });
    return () => {
      cancelled = true;
    };
  }, [scanSource, scanKey, printedLabel, db, account, keptCategory]);
  // Named only after the lookup, and only for fields that are still empty. A filled name or serial is never described as unread.
  const scanned =
    scanKey !== '' && !isResolving
      ? { code: scanSource ?? '', label: printedLabel, lookup: routeLookup?.key === scanKey ? routeLookup.lookup : undefined }
      : null;
  const scanHint = routeLookup?.key === scanKey ? routeLookup.hint : undefined;
  const suggestions = useCategorySuggestions({
    name: values.name,
    brand: values.brand,
    modelNumber: values.modelNumber,
    itemType: values.itemType,
    listing: scanHint?.listing,
    label: scanned?.label,
    remembered: scanHint?.remembered,
    allowed: allowedCategories,
  });
  const scanWarning = scanned
      ? scanNotice(
          {
            name: values.name,
            brand: values.brand,
            modelNumber: values.modelNumber,
            serialNumber: values.serialNumber,
            barcode: scanned.code,
          },
          { labelText: scanned.label, ocrAvailable: labelOcrAvailable(), lookup: scanned.lookup }
        )
      : null;
  const placeLabelCode = (field: LabelCodeField, code: string) => {
    if (field === 'batch') setValue('specs', withSpecValue(values.specs, 'Batch / PO', code, newSpecRow));
    else setValue(field, code);
  };
  const proof = computeFormProof(values);
  // The category's own fields (an IMEI, a size) are edited above; the free-form list holds only the rest.
  const detailFields = categoryFieldsFor(values.category, values.itemType);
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

  const photoQuery = searchHint(
    { name: values.name, brand: values.brand, modelNumber: values.modelNumber },
    scanSource ?? ''
  );
  const findPhotoOnline = () => {
    const sourceLink = values.specs.find((row) => row.key.trim().toLowerCase() === 'source')?.value ?? '';
    const address = productPageUrl(sourceLink) ?? productPageUrl(scanSource ?? '') ?? photoQuery;
    if (!address) return;
    const params: Record<string, string> = { q: address, photoQuery: photoQuery || address, fromForm: '1' };
    const put = (key: string, value: string | undefined) => {
      const text = value?.trim() ?? '';
      if (text) params[key] = text;
    };
    put('name', values.name);
    put('brand', values.brand);
    put('modelNumber', values.modelNumber);
    put('serialNumber', values.serialNumber);
    put('category', values.category);
    put('scanSource', scanSource);
    put('labelText', labelText);
    const specs = values.specs
      .filter((row) => row.key.trim() !== '' && row.value.trim() !== '')
      .map((row) => ({ key: row.key, value: row.value }));
    if (specs.length > 0) params.specsJson = JSON.stringify(specs);
    router.push({ pathname: '/find-online', params });
  };

  const goNext = () => {
    if (step === 0) {
      photoRef.current?.commitPending();
      // Leaving the name step is when the name, scan and the owner's history have all had their say. A clear answer is
      // filled in; a category the owner chose, or the scan chose, is left alone.
      const top = suggestions[0];
      if (top?.best && top.category !== values.category && (values.category === '' || assist.categoryNote !== null)) {
        assist.adoptCategory(top.category);
      }
    }
    // A Commercial plan files into Work only, so that one choice is made for the owner when they leave this step.
    if (step === 2 && values.recordClass === '' && filedAs === 'work') setValue('recordClass', 'work');
    const stepErrors = errorsOnStep(formErrors({ ...values, recordClass: filedAs }), step);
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
    if (input.photoUrl.trim() === '') {
      const standIn = categoryStandInImage(input.name, input.category);
      if (standIn) input.photoUrl = standIn;
    }
    const chosenType = findType(input.itemType);
    if (chosenType && !categoryAllowed(account, chosenType.category, keptCategory)) input.itemType = undefined;
    if (!categoryAllowed(account, input.category, keptCategory)) {
      Alert.alert('Category stays on this plan', WRONG_CATEGORY);
      return;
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
          <View style={styles.progress} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {Array.from({ length: WIZARD_STEP_COUNT }, (_, index) => (
              <View key={index} style={[styles.segment, { backgroundColor: index <= step ? colors.accent : colors.border }]} />
            ))}
          </View>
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
              standInUri={standInFor(values.photoUri, categoryStandInImage(values.name, values.category))}
              onChange={(uri) => {
                setValue('photoUri', uri);
                assist.readPhoto(uri);
              }}
              error={errors.photoUri}
              loading={isResolving || assist.reading}
              badges={photoStatusBadges({
                reading: assist.reading,
                categorySuggested: assist.categoryNote !== null,
                nameSuggested: assist.nameSuggested,
                ocr: assist.ocrNote,
              })}
            />
            {values.photoUri.trim() === '' && photoQuery !== '' ? (
              <PrimaryButton label="Find photo online" variant="secondary" onPress={findPhotoOnline} />
            ) : null}
            <FormField
              label="Name"
              wrap
              value={values.name}
              onChangeText={(text) => {
                assist.lockName();
                setValue('name', text);
                assist.suggestFromName(text);
              }}
              error={errors.name}
            />
            {assist.nameNote ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{assist.nameNote}</Text> : null}
          </View>
        ) : null}
        {step === 1 ? (
          <View style={styles.block}>
            {!assist.categoryNote && assist.reading ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>Checking the photo. Pick a category if you already know it.</Text>
            ) : null}
            {!assist.categoryNote && !assist.reading ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                {suggestions.length > 0
                  ? 'Likely matches are first, with the reason. Choose any other below. You can change it any time.'
                  : 'Choose the one that fits. You can change it any time.'}
              </Text>
            ) : null}
            <CategoryPicker
              options={categoryOptions}
              selected={values.category === '' ? undefined : values.category}
              onSelect={chooseCategory}
              suggestions={suggestions}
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
              taxRegion={values.taxRegion}
              onTaxRegion={(code) => setValue('taxRegion', code)}
              gstPaid={values.gstPaid}
              onGst={(text) => setValue('gstPaid', text)}
              gstError={errors.gstPaid}
              priceTax={values.priceTax}
              onTaxMode={chooseTax}
              allowRegionChange={false}
            />
            <FormField
              label="Purchased from"
              info={purchasedFromInfo(formTaxCode(values.currency, values.taxRegion))}
              value={values.store}
              onChangeText={(text) => setValue('store', text)}
              autoCapitalize="words"
            />
            <FilingField
              regionCode={formTaxCode(values.currency, values.taxRegion)}
              options={recordChoices(account, initialValues.recordClass)}
              selected={filedAs === '' ? undefined : filedAs}
              onSelect={(record) => {
                setValue('recordClass', record);
                if (record !== 'work') setValue('taxClaimable', false);
              }}
              error={errors.recordClass}
            />
            {filedAs === 'work' ? (
              <ClaimFields
                regionCode={formTaxCode(values.currency, values.taxRegion)}
                claimable={values.taxClaimable}
                onClaimable={(on) => setValue('taxClaimable', on)}
                usePct={values.workUsePct}
                onUsePct={(text) => setValue('workUsePct', text)}
                usePctError={errors.workUsePct}
                askUse
              />
            ) : null}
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
            <FormField
              label="Model number"
              value={values.modelNumber}
              onChangeText={(text) => {
                plate.clear('modelNumber');
                setValue('modelNumber', text);
              }}
              autoCapitalize="characters"
              pin={{
                label: 'Scan the model number',
                onPress: () => plate.pick('modelNumber'),
                disabled: plate.scanning !== null,
              }}
            />
            <PlateFieldNote field="modelNumber" note={plate.note} />
            <FormField
              label="Serial number"
              value={values.serialNumber}
              onChangeText={(text) => {
                plate.clear('serialNumber');
                setValue('serialNumber', text);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              pin={{
                label: 'Scan the serial number',
                onPress: () => plate.pick('serialNumber'),
                disabled: plate.scanning !== null,
              }}
            />
            <PlateFieldNote field="serialNumber" note={plate.note} />
            <CategoryDetails
              category={values.category}
              itemType={values.itemType}
              rows={values.specs}
              onChange={(rows) => setValue('specs', rows)}
            />
            {scanWarning ? <Text style={[styles.hint, { color: colors.tones.danger.foreground }]}>{scanWarning}</Text> : null}
            {scanned && scanned.label !== '' ? (
              <LabelCodeChips
                labelText={scanned.label}
                taken={[values.modelNumber, values.serialNumber, scanned.code, ...values.specs.map((row) => row.value)]}
                onUse={placeLabelCode}
              />
            ) : null}
            {scanned ? (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>
                Specs and setup steps appear here only when the code or the page listed them. Add any the scan missed.
              </Text>
            ) : null}
            <SpecsEditor
              rows={otherSpecRows(values.specs, detailFields)}
              onChange={(rows) => setValue('specs', mergeSpecRows(values.specs, detailFields, rows))}
            />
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
            <AddItemPreview values={values} />
            <FormProofMeter proof={proof} />
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              This is the item that will be saved. Add the receipt and the warranty card, or skip them and add both later.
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
        visible={plate.scanning !== null}
        onClose={plate.close}
        readLabel
        readPlate
        hint={
          plate.scanning === 'serialNumber'
            ? 'Point at the serial number on the item, a plate, paper, or a receipt.'
            : 'Point at the model number on the item, a plate, paper, or a receipt.'
        }
        onScan={(code, label) => plate.accept(code, label)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.four },
  heading: { gap: Spacing.one },
  progress: { flexDirection: 'row', gap: 4, marginBottom: Spacing.one },
  segment: { flex: 1, height: 2 },
  kicker: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase' },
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
