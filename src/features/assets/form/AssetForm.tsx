import { useRef, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Disclosure } from '@/components/Disclosure';
import { Spacing, useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';
import { useLedger } from '@/db/hooks';
import { categoryAllowed, categoryChoices, recordChoices } from '@/features/account/accountType';
import { scanDeps } from '@/features/catalog/online/scanDeps';
import { FETCHING_PRODUCT_DETAILS, resolveScan } from '@/features/catalog/online/scanResolution';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { FormExtractionNotice } from '@/features/capture/extract/FormExtractionNotice';
import { ReadLabelButton } from '@/features/capture/extract/ReadLabelButton';
import { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import type { NewAssetInput } from '@/types/asset';

import { SEGMENT_LABELS, findGroup, findType } from '../../registry/registry';
import { applyScanToForm } from './applyScanToForm';
import { ChoiceChips } from './components/ChoiceChips';
import { DateField } from './components/DateField';
import { FormField } from './components/FormField';
import { PriceTaxFields } from './components/PriceTaxFields';
import { LocationField } from './components/LocationField';
import { FormProofMeter } from './components/FormProofMeter';
import { PhotoField } from './components/PhotoField';
import { ReceiptField } from './components/ReceiptField';
import { SpecsEditor } from './components/SpecsEditor';
import { computeFormProof } from './formProof';
import { claimValuesSummary, filingSummary, identitySummary, proofSummary, serviceSummary, specsSummary, warrantySummary } from './formSummaries';
import type { AssetFormValues, PriceTaxMode } from './formValues';
import { useAssetForm } from './useAssetForm';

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
  onSubmit: (input: NewAssetInput) => Promise<void>;
}

/** Shared create and edit form for an asset passport. */
export function AssetForm({ initialValues, submitLabel, showReceipt, onSubmit }: AssetFormProps) {
  const colors = useTheme();
  const db = useSQLiteContext();
  const account = useLedger();
  const commercial = account === 'business';
  const form = useAssetForm(initialValues);
  const { values, errors, setValue, validate } = form;
  const extraction = useFormExtraction(form, commercial);
  const [isSaving, setIsSaving] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const fetchGeneration = useRef(0);
  const keptCategory = categoryAllowed(account, initialValues.category, '') ? initialValues.category : '';
  const hasErrors = Object.values(errors).some(Boolean);
  const insets = useSafeAreaInsets();
  const proof = computeFormProof(values);
  const type = findType(values.itemType);
  const group = findGroup(type?.group);
  const registeredType = type && group ? `${SEGMENT_LABELS[group.segment]}  ·  ${group.label}  ·  ${type.label}` : null;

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
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}>
        {showReceipt ? <FormProofMeter proof={proof} /> : null}

        <View style={styles.hero}>
          <PhotoField compact uri={values.photoUri} onChange={(uri) => setValue('photoUri', uri)} error={errors.photoUri} />
          <View style={styles.heroName}>
            <FormField label="Name" value={values.name} onChangeText={(t) => setValue('name', t)} error={errors.name} />
          </View>
        </View>
        {registeredType ? (
          <Text style={[styles.typeLine, { color: colors.textSecondary }]}>{registeredType}</Text>
        ) : (
          <ChoiceChips
            options={categoryChoices(account, initialValues.category)}
            selected={values.category === '' ? undefined : values.category}
            onSelect={(c) => setValue('category', c)}
          />
        )}
        <FormField label={`Price paid (${values.currency})`} value={values.purchasePrice} onChangeText={(t) => setValue('purchasePrice', t)} error={errors.purchasePrice} keyboardType="decimal-pad" />
        <DateField label="Purchase date" value={values.purchaseDate} onChange={(d) => setValue('purchaseDate', d)} error={errors.purchaseDate} />
        <LocationField
          accountType={account}
          currency={values.currency}
          value={values.location}
          onChange={(place) => setValue('location', place)}
          error={errors.location}
        />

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

          <Disclosure title="Brand, model & serial" summary={identitySummary(values)}>
            <FormField label="Brand" value={values.brand} onChangeText={(t) => setValue('brand', t)} />
            <FormField label="Model number" value={values.modelNumber} onChangeText={(t) => setValue('modelNumber', t)} autoCapitalize="characters" />
            <FormField label="Serial number" value={values.serialNumber} onChangeText={(t) => setValue('serialNumber', t)} autoCapitalize="characters" autoCorrect={false} />
            <PrimaryButton label="Scan barcode or QR" variant="secondary" onPress={() => setIsScanning(true)} />
            <ReadLabelButton onPhoto={extraction.readLabel} />
            <FormExtractionNotice extraction={extraction} kind="label" />
          </Disclosure>

          <Disclosure title="Warranty" summary={warrantySummary(values)} forceOpen={errors.warrantyEndDate !== undefined}>
            <FormField label="Provider (optional)" value={values.warrantyProvider} onChangeText={(t) => setValue('warrantyProvider', t)} placeholder="Manufacturer, retailer or insurer" />
            <ChoiceChips options={WARRANTY_OPTIONS} selected={warrantyMonths} onSelect={(m) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, m))} />
            <DateField label="Warranty ends" value={values.warrantyEndDate} onChange={(d) => setValue('warrantyEndDate', d)} error={errors.warrantyEndDate} />
            <View style={styles.extended}>
              <View style={styles.extendedText}>
                <Text style={[styles.extendedTitle, { color: colors.text }]}>Extended warranty</Text>
                <Text style={[styles.hint, { color: colors.textSecondary }]}>Turn this on only if you bought extra cover. Regista does not look one up.</Text>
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
            forceOpen={errors.maintenanceIntervalDays !== undefined || errors.nextServiceDate !== undefined}>
            <FormField label="Service every (days)" value={values.maintenanceIntervalDays} onChangeText={(t) => setValue('maintenanceIntervalDays', t)} error={errors.maintenanceIntervalDays} keyboardType="number-pad" placeholder="180" />
            <DateField label="Next service" value={values.nextServiceDate} onChange={(d) => setValue('nextServiceDate', d)} error={errors.nextServiceDate} clearable />
            <FormField label="Service notes (optional)" value={values.serviceNotes} onChangeText={(t) => setValue('serviceNotes', t)} multiline />
          </Disclosure>

          <Disclosure
            title={commercial ? 'Store, GST & filing' : 'Store & filing'}
            summary={filingSummary(values)}
            forceOpen={errors.gstPaid !== undefined || errors.workUsePct !== undefined}>
            <FormField label="Purchased from (optional)" value={values.store} onChangeText={(t) => setValue('store', t)} autoCapitalize="words" />
            <PriceTaxFields
              currency={values.currency}
              gstPaid={values.gstPaid}
              onGst={(text) => setValue('gstPaid', text)}
              gstError={errors.gstPaid}
              priceTax={values.priceTax}
              showTax={commercial}
              onTaxMode={(mode: PriceTaxMode) => {
                setValue('priceTax', mode);
                if (mode === 'hidden') setValue('gstPaid', '');
              }}
            />
            <ChoiceChips options={recordChoices(account, initialValues.recordClass)} selected={values.recordClass} onSelect={(c) => setValue('recordClass', c)} />
            {values.recordClass === 'work' ? (
              <FormField label="Work use (%)" value={values.workUsePct} onChangeText={(t) => setValue('workUsePct', t)} error={errors.workUsePct} keyboardType="number-pad" placeholder="100" />
            ) : null}
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Your own label for filing this record. Regista does not assess tax treatment; confirm with your accountant.
            </Text>
          </Disclosure>

          <Disclosure
            title="Claim values"
            summary={claimValuesSummary(values)}
            forceOpen={errors.replacementValue !== undefined || errors.actualCashValue !== undefined}>
            <FormField label={`Replacement cost today (${values.currency})`} value={values.replacementValue} onChangeText={(t) => setValue('replacementValue', t)} error={errors.replacementValue} keyboardType="decimal-pad" />
            <FormField label={`Worth today, actual cash value (${values.currency})`} value={values.actualCashValue} onChangeText={(t) => setValue('actualCashValue', t)} error={errors.actualCashValue} keyboardType="decimal-pad" />
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Insurers ask what it would cost to replace this item and what it is worth now. Leave these blank and claim exports show an estimate, clearly marked as one. It is not an appraisal.
            </Text>
          </Disclosure>

          <Disclosure title="Specifications" summary={specsSummary(values)}>
            <SpecsEditor rows={values.specs} onChange={(rows) => setValue('specs', rows)} />
          </Disclosure>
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
        visible={isScanning}
        busy={isFetching}
        hint={isFetching ? FETCHING_PRODUCT_DETAILS : 'Point at the barcode or QR code'}
        onClose={() => {
          fetchGeneration.current += 1;
          setIsFetching(false);
          setIsScanning(false);
        }}
        onScan={(raw) => {
          const text = raw.trim();
          if (text === '') return;
          const generation = fetchGeneration.current + 1;
          fetchGeneration.current = generation;
          setIsFetching(true);
          void resolveScan(text, scanDeps(db))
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
  hint: { fontSize: 12, lineHeight: 17 },
  extended: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  extendedText: { flex: 1, gap: Spacing.one },
  extendedTitle: { fontSize: 16 },
  hero: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  heroName: { flex: 1 },
  more: { marginTop: Spacing.two },
  typeLine: { fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  content: { padding: Spacing.three, gap: Spacing.four, paddingBottom: Spacing.four },
  footer: {
    gap: Spacing.two,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  errorSummary: { fontSize: 13, textAlign: 'center' },
});
