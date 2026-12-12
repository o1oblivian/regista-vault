import { useRef, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Disclosure } from '@/components/Disclosure';
import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';
import { useLedger } from '@/db/hooks';
import { categoryAllowed, categoryChoices, recordChoices } from '@/features/account/accountType';
import { scanDeps } from '@/features/catalog/online/scanDeps';
import { FETCHING_PRODUCT_DETAILS, resolveScan, type CodeLookup } from '@/features/catalog/online/scanResolution';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { scanNotice } from '@/features/intake/readLabel';
import { labelOcrAvailable } from '@/features/intake/sampleLabel';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import { ReadLabelButton } from '@/features/capture/extract/ReadLabelButton';
import { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import { PlateFieldNote, usePlateNumber } from '@/features/capture/extract/usePlateNumber';
import type { NewAssetInput } from '@/types/asset';

import { SEGMENT_LABELS, findGroup, findType } from '../../registry/registry';
import { applyScanToForm, withStoredScanPhoto } from './applyScanToForm';
import { CategoryPicker } from './components/CategoryPicker';
import { ChoiceChips } from './components/ChoiceChips';
import { ClaimFields } from './components/ClaimFields';
import { DateField } from './components/DateField';
import { FilingField } from './components/FilingField';
import { FormField } from './components/FormField';
import { PriceTaxFields } from './components/PriceTaxFields';
import { LocationField } from './components/LocationField';
import { FormProofMeter } from './components/FormProofMeter';
import { EditItemPhotos } from './components/EditItemPhotos';
import { PhotoField } from './components/PhotoField';
import { ReceiptField } from './components/ReceiptField';
import { SpecsEditor } from './components/SpecsEditor';
import { CategoryDetails } from './components/CategoryDetails';
import { LabelCodeChips, type LabelCodeField } from './components/LabelCodeChips';
import { categoryFieldsFor, mergeSpecRows, otherSpecRows, withSpecValue } from '@/features/assets/categoryFields';
import { editFocusOpens, type EditFocus } from './editFocus';
import { formTaxCode, purchasedFromInfo } from './fieldInfo';
import { computeFormProof } from './formProof';
import { claimValuesSummary, filingSummary, identitySummary, proofSummary, serviceSummary, specsSummary, warrantySummary } from './formSummaries';
import { newSpecRow, type AssetFormValues, type PriceTaxMode } from './formValues';
import { useAssetForm } from './useAssetForm';
import { useCategorySuggestions } from './useCategorySuggestions';
import { FocusAnchor, useEditFocus, type EditContentHandle, type EditScrollHandle } from './useEditFocus';

const WRONG_CATEGORY = 'That category belongs to the other plan. A Residential plan files household gear. A Commercial plan files business gear.';

const WARRANTY_OPTIONS = [12, 24, 36, 60].map((months) => ({
  value: months,
  label: months % 12 === 0 ? `${months / 12} yr` : `${months} mo`,
}));

interface AssetFormProps {
  initialValues: AssetFormValues;
  submitLabel: string;
  /** Receipts are captured here only for new assets; afterwards they are managed from the asset screen. */
  showReceipt: boolean;
  /** When set, photos can be added, removed, and chosen as the main photo. */
  assetId?: string;
  /** Scrolls to this field and focuses its input. Omitted, the form stays at the top. */
  focus?: EditFocus;
  onSubmit: (input: NewAssetInput) => Promise<void>;
}

/** Shared create and edit form for an asset passport. */
export function AssetForm({ initialValues, submitLabel, showReceipt, assetId, focus, onSubmit }: AssetFormProps) {
  const colors = useTheme();
  const db = useSQLiteContext();
  const account = useLedger();
  const form = useAssetForm(initialValues);
  const { values, errors, setValue, validate } = form;
  const extraction = useFormExtraction(form);
  const plate = usePlateNumber((field, value) => setValue(field, value));
  const [isSaving, setIsSaving] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  /** True after a scan in this form, so a missing field can be named once the lookup has finished. */
  const [scanChecked, setScanChecked] = useState(false);
  const [scannedCode, setScannedCode] = useState('');
  const [scannedLabel, setScannedLabel] = useState('');
  /** What the catalogs said about the scanned code, so an empty Name can say why. */
  const [scannedLookup, setScannedLookup] = useState<CodeLookup | undefined>(undefined);
  const fetchGeneration = useRef(0);
  const keptCategory = categoryAllowed(account, initialValues.category, '') ? initialValues.category : '';
  const categoryOptions = categoryChoices(account, initialValues.category);
  const suggestions = useCategorySuggestions({
    name: values.name,
    brand: values.brand,
    modelNumber: values.modelNumber,
    itemType: values.itemType,
    label: scannedLabel,
    allowed: categoryOptions.map((option) => option.value),
    excludeId: assetId,
    // An existing item was filed on purpose; what it was last filed under is no reason to move it.
    useMemory: !assetId,
  });
  // On an existing item only a clear, different answer is worth raising. A new one lists the likely matches.
  const shownSuggestions = assetId
    ? suggestions.filter((suggestion) => suggestion.best && suggestion.category !== values.category)
    : suggestions;
  const scanWarning =
    scanChecked && !isFetching
      ? scanNotice(
          {
            name: values.name,
            brand: values.brand,
            modelNumber: values.modelNumber,
            serialNumber: values.serialNumber,
            barcode: scannedCode,
          },
          { labelText: scannedLabel, ocrAvailable: labelOcrAvailable(), lookup: scannedLookup }
        )
      : null;
  const hasErrors = Object.values(errors).some(Boolean);
  const insets = useSafeAreaInsets();
  const proof = computeFormProof(values);
  const type = findType(values.itemType);
  const group = findGroup(type?.group);
  const registeredType = type && group ? `${SEGMENT_LABELS[group.segment]}  ·  ${group.label}  ·  ${type.label}` : null;
  const opened = editFocusOpens(focus);
  // The category's own fields (an IMEI, a size) are edited above; the free-form list holds only the rest.
  const detailFields = categoryFieldsFor(values.category, values.itemType);
  const placeLabelCode = (field: LabelCodeField, code: string) => {
    if (field === 'batch') setValue('specs', withSpecValue(values.specs, 'Batch / PO', code, newSpecRow));
    else setValue(field, code);
  };
  // Scanning is for finding a serial number. Once the item has one, the scan buttons only add clutter.
  const hadSerial = initialValues.serialNumber.trim() !== '';
  const scrollRef = useRef<EditScrollHandle>(null);
  const contentRef = useRef<EditContentHandle>(null);
  const targeting = useEditFocus(focus, scrollRef, contentRef);

  const warrantyMonths = WARRANTY_OPTIONS.find(
    (option) => addMonthsIso(values.purchaseDate, option.value) === values.warrantyEndDate
  )?.value;

  const save = async () => {
    const input = validate();
    if (input && !categoryAllowed(account, input.category, initialValues.category)) {
      Alert.alert('Category stays on this plan', WRONG_CATEGORY);
      return;
    }
    if (!input) return;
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
        ref={scrollRef}
        contentContainerStyle={styles.contentGrow}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        <View ref={contentRef} collapsable={false} style={styles.content}>
        {showReceipt ? <FormProofMeter proof={proof} /> : null}

        {assetId ? (
          <EditItemPhotos assetId={assetId} coverUri={values.photoUri} onCoverChange={(uri) => setValue('photoUri', uri)} />
        ) : (
          <PhotoField uri={values.photoUri} onChange={(uri) => setValue('photoUri', uri)} error={errors.photoUri} />
        )}
        <FocusAnchor name="name" active={focus === 'name'} handles={targeting}>
          <FormField
            inputRef={targeting.bindInput.name}
            label="Name"
            wrap
            value={values.name}
            onChangeText={(t) => setValue('name', t)}
            error={errors.name}
          />
        </FocusAnchor>
        {assetId ? (
          <FocusAnchor name="secondName" active={focus === 'secondName'} handles={targeting}>
            <FormField
              inputRef={targeting.bindInput.secondName}
              label="Second name"
              value={values.secondName}
              onChangeText={(t) => setValue('secondName', t)}
              autoCapitalize="words"
              placeholder="Another name this item goes by"
            />
          </FocusAnchor>
        ) : null}
        <FocusAnchor name="category" active={focus === 'category'} handles={targeting}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
          {registeredType ? (
            <Text style={[styles.typeLine, { color: colors.textSecondary }]}>{registeredType}</Text>
          ) : (
            <CategoryPicker
              options={categoryOptions}
              selected={values.category === '' ? undefined : values.category}
              onSelect={(c) => setValue('category', c)}
              suggestions={shownSuggestions}
            />
          )}
        </FocusAnchor>
        <Disclosure title="Brand, model & serial" summary={identitySummary(values)} defaultOpen>
          <FormField label="Brand" value={values.brand} onChangeText={(t) => setValue('brand', t)} />
          <FormField
            label="Model number"
            value={values.modelNumber}
            onChangeText={(t) => {
              plate.clear('modelNumber');
              setValue('modelNumber', t);
            }}
            autoCapitalize="characters"
            pin={{
              label: 'Scan the model number',
              onPress: () => plate.pick('modelNumber'),
              disabled: plate.scanning !== null,
            }}
          />
          <PlateFieldNote field="modelNumber" note={plate.note} />
          <FocusAnchor name="serialNumber" active={focus === 'serialNumber'} handles={targeting}>
            <FormField
              inputRef={targeting.bindInput.serialNumber}
              label="Serial number"
              value={values.serialNumber}
              onChangeText={(t) => {
                plate.clear('serialNumber');
                setValue('serialNumber', t);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              pin={{
                label: 'Scan the serial number',
                onPress: () => plate.pick('serialNumber'),
                disabled: plate.scanning !== null,
              }}
            />
          </FocusAnchor>
          <PlateFieldNote field="serialNumber" note={plate.note} />
          <CategoryDetails category={values.category} itemType={values.itemType} rows={values.specs} onChange={(rows) => setValue('specs', rows)} />
          {hadSerial ? null : (
            <>
              <PrimaryButton label="Scan barcode or QR" variant="secondary" onPress={() => setIsScanning(true)} />
              {scanWarning ? <Text style={[styles.hint, { color: colors.tones.danger.foreground }]}>{scanWarning}</Text> : null}
              {scannedLabel !== '' ? (
                <LabelCodeChips
                  labelText={scannedLabel}
                  taken={[values.modelNumber, values.serialNumber, scannedCode, ...values.specs.map((row) => row.value)]}
                  onUse={placeLabelCode}
                />
              ) : null}
              <ReadLabelButton onPhoto={extraction.readLabel} />
            </>
          )}
          <FormExtractionNotice extraction={extraction} kind="label" />
        </Disclosure>
        <FocusAnchor name="price" active={focus === 'price'} handles={targeting}>
          <FormField
            inputRef={targeting.bindInput.price}
            label={`Price paid (${values.currency})`}
            value={values.purchasePrice}
            onChangeText={(t) => setValue('purchasePrice', t)}
            error={errors.purchasePrice}
            keyboardType="decimal-pad"
          />
        </FocusAnchor>
        <DateField label="Purchase date" value={values.purchaseDate} onChange={(d) => setValue('purchaseDate', d)} error={errors.purchaseDate} />
        <FormField
          label="Purchased from"
          info={purchasedFromInfo(formTaxCode(values.currency, values.taxRegion))}
          value={values.store}
          onChangeText={(t) => setValue('store', t)}
          autoCapitalize="words"
          placeholder="Store, website or seller"
        />
        <FocusAnchor name="location" active={focus === 'location'} handles={targeting}>
          <LocationField
            accountType={account}
            currency={values.currency}
            value={values.location}
            onChange={(place) => setValue('location', place)}
            error={errors.location}
            inputRef={targeting.bindInput.location}
          />
        </FocusAnchor>

        <View style={styles.more}>
          {showReceipt ? (
            <Disclosure title="Receipt & warranty card" summary={proofSummary(values)} defaultOpen>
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
            </Disclosure>
          ) : null}

          <Disclosure
            title="Warranty"
            summary={warrantySummary(values)}
            defaultOpen={opened.warranty}
            forceOpen={errors.warrantyEndDate !== undefined}>
            <ChoiceChips options={WARRANTY_OPTIONS} selected={warrantyMonths} onSelect={(m) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, m))} />
            <DateField label="Warranty ends" value={values.warrantyEndDate} onChange={(d) => setValue('warrantyEndDate', d)} error={errors.warrantyEndDate} />
            <FocusAnchor name="warrantyProvider" active={focus === 'warrantyProvider'} handles={targeting}>
              <FormField
                inputRef={targeting.bindInput.warrantyProvider}
                label="Provider (optional)"
                value={values.warrantyProvider}
                onChangeText={(t) => setValue('warrantyProvider', t)}
                placeholder="Manufacturer, retailer or insurer"
              />
            </FocusAnchor>
            <View style={styles.extended}>
              <View style={styles.extendedText}>
                <Text style={[styles.extendedTitle, { color: colors.text }]}>Extended warranty</Text>
                <Text style={[styles.hint, { color: colors.textSecondary }]}>Only if you bought extra cover.</Text>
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
                onChangeText={(t) => setValue('extendedWarrantyNote', t)}
                placeholder="Provider and end date, as printed"
                multiline
              />
            ) : null}
          </Disclosure>

          <Disclosure
            title="Service"
            summary={serviceSummary(values)}
            defaultOpen={opened.service}
            forceOpen={errors.maintenanceIntervalDays !== undefined || errors.nextServiceDate !== undefined}>
            <FocusAnchor name="service" active={focus === 'service'} handles={targeting}>
              <FormField
                inputRef={targeting.bindInput.service}
                label="Service every (days)"
                value={values.maintenanceIntervalDays}
                onChangeText={(t) => setValue('maintenanceIntervalDays', t)}
                error={errors.maintenanceIntervalDays}
                keyboardType="number-pad"
                placeholder="180"
              />
            </FocusAnchor>
            <DateField label="Next service" value={values.nextServiceDate} onChange={(d) => setValue('nextServiceDate', d)} error={errors.nextServiceDate} clearable />
            <FocusAnchor name="notes" active={focus === 'notes'} handles={targeting}>
              <FormField
                inputRef={targeting.bindInput.notes}
                label="Service notes (optional)"
                value={values.serviceNotes}
                onChangeText={(t) => setValue('serviceNotes', t)}
                multiline
              />
            </FocusAnchor>
          </Disclosure>

          <FocusAnchor name="tax" active={focus === 'tax'} handles={targeting}>
            <Disclosure
              title="Tax & filing"
              summary={filingSummary(values)}
              defaultOpen={opened.tax}
              forceOpen={
                errors.gstPaid !== undefined || errors.workUsePct !== undefined || errors.recordClass !== undefined
              }>
              <PriceTaxFields
                currency={values.currency}
                taxRegion={values.taxRegion}
                onTaxRegion={(code) => setValue('taxRegion', code)}
                gstPaid={values.gstPaid}
                onGst={(text) => setValue('gstPaid', text)}
                gstError={errors.gstPaid}
                priceTax={values.priceTax}
                onTaxMode={(mode: PriceTaxMode) => {
                  setValue('priceTax', mode);
                  if (mode === 'hidden') setValue('gstPaid', '');
                }}
              />
              <FilingField
                regionCode={formTaxCode(values.currency, values.taxRegion)}
                options={recordChoices(account, initialValues.recordClass)}
                selected={values.recordClass === '' ? undefined : values.recordClass}
                onSelect={(c) => setValue('recordClass', c)}
                error={errors.recordClass}
              />
              <ClaimFields
                regionCode={formTaxCode(values.currency, values.taxRegion)}
                claimable={values.taxClaimable}
                onClaimable={(on) => setValue('taxClaimable', on)}
                usePct={values.workUsePct}
                onUsePct={(t) => setValue('workUsePct', t)}
                usePctError={errors.workUsePct}
                askUse={values.recordClass === 'work'}
              />
            </Disclosure>
          </FocusAnchor>

          <Disclosure
            title="Claim values"
            summary={claimValuesSummary(values)}
            forceOpen={errors.replacementValue !== undefined || errors.actualCashValue !== undefined}>
            <FormField label={`Replacement cost today (${values.currency})`} value={values.replacementValue} onChangeText={(t) => setValue('replacementValue', t)} error={errors.replacementValue} keyboardType="decimal-pad" />
            <FormField label={`Worth today, actual cash value (${values.currency})`} value={values.actualCashValue} onChangeText={(t) => setValue('actualCashValue', t)} error={errors.actualCashValue} keyboardType="decimal-pad" />
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Insurers ask what it would cost to replace this and what it is worth now. Left blank, claim exports show a marked estimate, not an appraisal.
            </Text>
          </Disclosure>

          <Disclosure title="Specifications" summary={specsSummary(values)}>
            <SpecsEditor
              rows={otherSpecRows(values.specs, detailFields)}
              onChange={(rows) => setValue('specs', mergeSpecRows(values.specs, detailFields, rows))}
            />
          </Disclosure>
        </View>
        </View>
      </ScrollView>
      <View
        style={[
          styles.footer,
          { backgroundColor: colors.background, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, Spacing.three) },
        ]}>
        {hasErrors ? (
          <Text style={[styles.errorSummary, { color: colors.tones.danger.foreground }]}>
            Some fields need attention. They are marked above.
          </Text>
        ) : null}
        <PrimaryButton label={submitLabel} onPress={save} loading={isSaving} />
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
        onScan={(raw, label) => {
          const text = raw.trim();
          if (text === '' && !label?.trim()) return;
          setScannedCode(text);
          setScannedLabel(label?.trim() ?? '');
          setScannedLookup(undefined);
          const generation = fetchGeneration.current + 1;
          fetchGeneration.current = generation;
          setScanChecked(true);
          setIsFetching(true);
          void resolveScan(text, scanDeps(db), label)
            .then((resolved) => withStoredScanPhoto(resolved))
            .then((resolved) => {
              if (fetchGeneration.current !== generation) return;
              setIsFetching(false);
              setScannedLookup(resolved.lookup);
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
  hint: { fontSize: 12, lineHeight: 17 },
  extended: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  extendedText: { flex: 1, gap: Spacing.one },
  extendedTitle: { fontSize: 16 },
  more: { marginTop: Spacing.two },
  typeLine: { fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  fieldLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', marginBottom: 8 },
  contentGrow: { flexGrow: 1 },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.four },
  footer: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  errorSummary: { fontSize: 13, textAlign: 'center' },
});
