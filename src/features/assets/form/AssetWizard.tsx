import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/PrimaryButton';
import { HEADING_FONT, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useTaxRateOverrides } from '@/db/hooks';
import { categoryAllowed, categoryAllowedForFiling, categoryChoices, filingLedger } from '@/domain/account/accountType';
import { suggestedTaxAmount, suggestionRate } from '@/domain/tax/taxAmount';
import { keptLocalPhoto, takePendingFormPhoto, takePendingPageFacts, takePendingFormName } from '@/features/add/itemPhoto';
import { categoryStandInImage } from '@/features/add/photoChoice';
import { brandFromItemName } from '@/features/capture/autofill/listingHints';
import { useItemAutofill } from '@/features/capture/autofill/useItemAutofill';
import { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import { usePhotoAssist } from '@/features/capture/vision/usePhotoAssist';
import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import { findType } from '@/features/registry/registry';
import { PlateReader } from '@/features/scan/components/PlateReader';
import { SerialScanModal } from '@/features/scan/components/SerialScanModal';
import { scanNotice } from '@/features/scan/readLabel';
import { labelOcrAvailable } from '@/features/scan/sampleLabel';
import { scanDeps } from '@/features/scan/scanDeps';
import { resolveScanOnce } from '@/features/scan/scanMemo';
import type { CodeLookup, ResolvedScan } from '@/features/scan/scanTypes';
import { productPageUrl, searchHint } from '@/features/scan/scanWebFallback';
import { plateName, usePlateNumber } from '@/features/scan/usePlateNumber';
import { useLedger } from '@/features/subscription/usePlan';
import { errorMessage } from '@/lib/errorMessage';
import type { AssetCategory, NewAssetInput } from '@/types/asset';

import { categoryFieldsFor, withSpecValue } from '../categoryFields';
import { autoSelectedCategory } from '../categorySuggestions';
import { applyScanToForm, withStoredScanPhoto } from './applyScanToForm';
import { type LabelCodeField } from './components/LabelCodeChips';
import { type PhotoFieldHandle } from './components/PhotoField';
import { formTaxCode } from './fieldInfo';
import { computeFormProof } from './formProof';
import { formErrors, newSpecRow, toAssetInput, type AssetFormValues, type PriceTaxMode } from './formValues';
import { useAssetForm } from './useAssetForm';
import { useTaxPrefill } from './useTaxPrefill';
import { useCategorySuggestions } from './useCategorySuggestions';
import { CategoryStep } from './wizard/CategoryStep';
import { DetailsStep } from './wizard/DetailsStep';
import { NameStep } from './wizard/NameStep';
import { PurchaseStep } from './wizard/PurchaseStep';
import { ReviewStep } from './wizard/ReviewStep';
import { WarrantyStep } from './wizard/WarrantyStep';
import { WhenWhereStep } from './wizard/WhenWhereStep';
import { WIZARD_STEP_COUNT, errorsOnStep, firstStepWithErrors } from './wizardSteps';

const WIZARD_TITLE_KEYS = [
  'wizard.name',
  'wizard.category',
  'wizard.price',
  'wizard.whenWhere',
  'wizard.details',
  'wizard.warranty',
  'wizard.review',
] as const;

interface AssetWizardProps {
  initialValues: AssetFormValues;
  /** Raw scan text. Looked up once after the form opens, without blocking the steps. */
  scanSource?: string;
  /** Text read from the product's printed label in the same scan. Looked up together with `scanSource`. */
  labelText?: string;
  submitLabel: string;
  /** Asked just before saving a form that passed its checks. Return false to stop the save and keep the form open. */
  beforeSave?: () => boolean;
  onSubmit: (input: NewAssetInput) => Promise<void>;
}

/**
 * Add-item flow, one step at a time. Scan values stay in the form while the owner moves
 * back and forward. Save runs on the last step, or at once from Quick Save for an item a scan has filled in.
 */
export function AssetWizard({ initialValues, scanSource, labelText, submitLabel, beforeSave, onSubmit }: AssetWizardProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const db = useSQLiteContext();
  const { data: rateOverrides } = useTaxRateOverrides();
  const account = useLedger();
  const commercial = account === 'business';
  const keptCategory = categoryAllowed(account, initialValues.category, '') ? initialValues.category : '';
  const form = useAssetForm(
    commercial && initialValues.recordClass === ''
      ? { ...initialValues, recordClass: 'work', taxClaimable: true }
      : initialValues,
  );
  const { values, setValue, setErrors } = form;
  useTaxPrefill(form);
  const autofill = useItemAutofill(form, labelText);
  const extraction = useFormExtraction({
    current: form.current,
    setMany: (patch) => autofill.adopt('receipt', () => form.setMany(patch)),
  });
  const plate = usePlateNumber((field, value) => setValue(field, value));
  /** What the filing chips show. A Commercial plan starts on Work until the owner picks another filing. */
  const filedAs = values.recordClass === '' && commercial ? 'work' : values.recordClass;
  const ledger = filingLedger(account, filedAs);
  const shownCategory = values.category !== '' ? values.category : keptCategory;
  const categoryOptions = categoryChoices(ledger, shownCategory);
  const allowedCategories = categoryOptions.map((choice) => choice.value);
  const assist = usePhotoAssist(form, allowedCategories, autofill.fillFromPhoto);
  const photoRef = useRef<PhotoFieldHandle>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollOffset = useRef(0);
  const [step, setStep] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [resolvedScan, setResolvedScan] = useState<string | null>(null);
  /** What the catalogs said about the code the form was opened with, once its lookup has finished. */
  const [routeLookup, setRouteLookup] = useState<{ key: string; lookup?: CodeLookup; hint?: ResolvedScan['categoryHint'] } | null>(null);
  const printedLabel = labelText?.trim() ?? '';
  const scanKey = `${scanSource?.trim() ?? ''}\n${printedLabel}`.trim();
  const isResolving = scanKey !== '' && resolvedScan !== scanKey;
  const formRef = useRef(form);
  const autofillRef = useRef(autofill);
  const assistRef = useRef(assist);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    formRef.current = form;
    autofillRef.current = autofill;
    assistRef.current = assist;
  });

  useEffect(() => {
    scrollOffset.current = 0;
  }, [step]);

  // The banner above Brand/Model grows or shrinks as a page read lands or is dismissed. Moving the scroll by the
  // same amount keeps the fields the owner is looking at where they were, instead of letting them jump.
  const shiftScroll = useCallback((delta: number) => {
    if (delta === 0) return;
    const y = scrollOffset.current;
    if (y <= 0) return;
    const next = Math.max(0, y + delta);
    scrollOffset.current = next;
    scrollRef.current?.scrollTo({ y: next, animated: false });
  }, []);

  useFocusEffect(
    useCallback(() => {
      const uri = takePendingFormPhoto();
      if (uri) formRef.current.setValue('photoUri', uri);
      const pendingName = takePendingFormName();
      // Find online only stages a name when it should replace the one on the form.
      if (pendingName) formRef.current.setValue('name', pendingName);
      const facts = takePendingPageFacts();
      if (facts) autofillRef.current.fillFromPage(facts);
      // Returning from Find photo online with a product name or brand should suggest the category just like typing
      // the name did on Step 1, so the Step 2 Suggested banner is not skipped on that path.
      const after = formRef.current.current();
      if ((pendingName || facts) && after.name.trim() !== '') assistRef.current.suggestFromName(after.name);
    }, [])
  );

  useEffect(() => {
    const raw = scanSource?.trim() ?? '';
    if (scanKey === '') return;
    let cancelled = false;
    // The code's own fields, and what the label printed, are already in the form. This only fills what a lookup can add.
    // The route that opened this form has usually just asked the catalogs this same question. Its answer is reused.
    void resolveScanOnce(raw, scanDeps(db), printedLabel)
      .then((resolved) => withStoredScanPhoto(resolved))
      .then((resolved) => {
        if (cancelled) return;
        const local = formRef.current.current().photoUri;
        autofillRef.current.adopt('barcode lookup', () =>
          applyScanToForm(formRef.current, resolved, account, keptCategory, { source: raw, labelText: printedLabel })
        );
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
  // With no manual category choice, the selected category follows the top-ranked suggestion, so Step 5's own
  // fields always match the category Step 2 leads with.
  useEffect(() => {
    if (assist.categoryLocked) return;
    const top = suggestions[0];
    if (!top || top.category === values.category) return;
    assist.adoptCategory(top.category);
  }, [assist, suggestions, values.category]);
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
  const detailFields = categoryFieldsFor(values.category, values.itemType, [values.name, scanned?.label ?? '']);
  const last = step === WIZARD_STEP_COUNT - 1;

  const chooseCategory = (category: AssetCategory) => {
    assist.lockCategory();
    setValue('category', category);
    if (values.location.trim() === '') setValue('location', DEFAULT_LOCATIONS[category]);
  };

  const chooseTax = (mode: PriceTaxMode) => {
    setValue('priceTax', mode);
    if (mode === 'hidden') {
      setValue('gstPaid', '');
      return;
    }
    const taxCode = formTaxCode(values.currency, values.taxRegion);
    const rate = suggestionRate(values.taxRate, taxCode, rateOverrides ?? {});
    if (rate === null) return;
    const next = suggestedTaxAmount(values.purchasePrice, mode, taxCode, rate);
    if (next !== null) setValue('gstPaid', next);
  };

  // The plan can arrive after the first paint. Work, and the claim mark, are filled in once, while filing is still open.
  useEffect(() => {
    if (!commercial || values.recordClass !== '') return;
    setValue('recordClass', 'work');
    setValue('taxClaimable', true);
  }, [commercial, setValue, values.recordClass]);

  const photoQuery = searchHint(
    { name: values.name, brand: values.brand, modelNumber: values.modelNumber },
    scanSource ?? ''
  );
  const findPhotoOnline = (detailsOnly = false) => {
    const sourceLink = values.specs.find((row) => row.key.trim().toLowerCase() === 'source')?.value ?? '';
    // A photo search starts fresh from the current name. Only the details lookup goes back to a known page.
    const address = detailsOnly ? (productPageUrl(sourceLink) ?? productPageUrl(scanSource ?? '') ?? photoQuery) : photoQuery;
    if (!address) return;
    const params: Record<string, string> = { q: address, photoQuery: photoQuery || address, fromForm: '1' };
    if (detailsOnly) params.detailsOnly = '1';
    const put = (key: string, value: string | undefined) => {
      const text = value?.trim() ?? '';
      if (text) params[key] = text;
    };
    put('nameLocked', assist.nameLocked ? '1' : undefined);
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
      // Leaving the name step is when the name, scan and the owner's history have all had their say. The top-ranked
      // suggestion is selected; a category the owner chose is left alone.
      const top = suggestions[0];
      const selected = autoSelectedCategory(values.category, suggestions, assist.categoryLocked);
      if (top && selected !== '' && selected !== values.category) {
        assist.adoptCategory(selected);
      }
    }
    // Entering Step 5 with no brand yet: a known maker named in the item name (for example "Charger Samsung")
    // is filled in, while anything ambiguous stays blank for the owner.
    if (step === 3 && values.brand.trim() === '') {
      const inferred = brandFromItemName(values.name);
      if (inferred) setValue('brand', inferred);
    }
    // A Commercial plan starts on Work. Leaving this step keeps that choice when the owner has not picked another.
    if (step === 2 && values.recordClass === '' && filedAs === 'work') {
      setValue('recordClass', 'work');
      setValue('taxClaimable', true);
    }
    const stepErrors = errorsOnStep(formErrors({ ...values, recordClass: filedAs }), step);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((current) => Math.min(current + 1, WIZARD_STEP_COUNT - 1));
  };

  /** Checks `source` as the form, then saves it. */
  const submit = async (source: AssetFormValues) => {
    const found = formErrors(source);
    const earlier = firstStepWithErrors(found);
    if (earlier !== undefined) {
      setErrors(found);
      setStep(earlier);
      return;
    }
    const result = toAssetInput(source);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    const input = result.input;
    if (input.photoUrl.trim() === '') {
      const standIn = categoryStandInImage(input.name, input.category);
      if (standIn) input.photoUrl = standIn;
    }
    const chosenType = findType(input.itemType);
    if (chosenType && !categoryAllowedForFiling(account, input.recordClass ?? '', chosenType.category, keptCategory)) input.itemType = undefined;
    if (!categoryAllowedForFiling(account, input.recordClass ?? '', input.category, keptCategory)) {
      Alert.alert(t('wizard.categoryPlanStays'), t('wizard.categoryPlanBody'));
      return;
    }
    // Last, so the plan prompt only ever appears for an item that could be saved: the form is filled in first.
    if (beforeSave && !beforeSave()) return;
    setIsSaving(true);
    try {
      await onSubmit(input);
    } catch (error) {
      Alert.alert(t('common.couldNotSave'), errorMessage(error));
      setIsSaving(false);
    }
  };

  const save = () => submit(values);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        key={step}
        ref={scrollRef}
        onScroll={(event) => {
          scrollOffset.current = event.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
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
            {t('wizard.stepOf', { step: step + 1, total: WIZARD_STEP_COUNT })}
          </Text>
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
            {t(WIZARD_TITLE_KEYS[step] ?? 'wizard.review')}
          </Text>
        </View>
        {step === 0 ? (
          <NameStep
            form={form}
            assist={assist}
            photoRef={photoRef}
            isResolving={isResolving}
            canFindPhoto={photoQuery !== ''}
            onFindPhoto={() => findPhotoOnline()}
          />
        ) : null}
        {step === 1 ? (
          <CategoryStep
            form={form}
            assist={assist}
            suggestions={suggestions}
            categoryOptions={categoryOptions}
            tradeList={ledger === 'business'}
            onChooseCategory={chooseCategory}
          />
        ) : null}
        {step === 2 ? (
          <PurchaseStep
            form={form}
            account={account}
            initialRecordClass={initialValues.recordClass}
            filedAs={filedAs}
            onChooseTax={chooseTax}
          />
        ) : null}
        {step === 3 ? <WhenWhereStep form={form} account={account} /> : null}
        {step === 4 ? (
          <DetailsStep
            form={form}
            plate={plate}
            autofill={autofill}
            onFindOnline={photoQuery !== '' ? () => findPhotoOnline(true) : undefined}
            scanned={scanned}
            scanWarning={scanWarning}
            detailFields={detailFields}
            onUseLabelCode={placeLabelCode}
            onContentShift={shiftScroll}
          />
        ) : null}
        {step === 5 ? <WarrantyStep form={form} /> : null}
        {step === 6 ? <ReviewStep form={form} proof={proof} extraction={extraction} /> : null}
      </ScrollView>
      <View
        style={[
          styles.footer,
          { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.three) },
        ]}>
        {step > 0 ? (
          <PrimaryButton label={t('common.back')} variant="secondary" onPress={() => setStep((current) => current - 1)} style={styles.footerButton} />
        ) : null}
        <PrimaryButton
          label={last ? submitLabel : t('common.next')}
          onPress={last ? save : goNext}
          loading={isSaving}
          style={styles.footerButton}
        />
      </View>
      {autofill.needsPageReader ? <PlateReader onStatus={() => undefined} /> : null}
      <SerialScanModal
        visible={plate.scanning !== null}
        onClose={plate.close}
        readLabel
        readPlate
        isWanted={plate.wants}
        wantedName={plateName(plate.scanning)}
        hint={
          plate.scanning === 'serialNumber'
            ? t('wizard.scanSerialHint')
            : t('wizard.scanModelHint')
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
  footer: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerButton: { flex: 1 },
});
