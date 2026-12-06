import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/components/primary-button';
import { Disclosure } from '@/components/Disclosure';
import { Spacing, useTheme } from '@/core/theme';
import { addMonthsIso } from '@/lib/dates';
import { useAccountType } from '@/db/hooks';
import { DEFAULT_ACCOUNT_TYPE, decksFor, type AccountType } from '@/features/account/accountType';
import { serialFromScan } from '@/features/catalog/online/scannedCode';
import { SerialScanModal } from '@/features/intake/components/SerialScanModal';
import { RECORD_CLASSES, type AssetCategory, type NewAssetInput } from '@/types/asset';

import { RECORD_CLASS_LABELS } from '../../records/recordClass';
import { SEGMENT_LABELS, findGroup, findType } from '../../registry/registry';
import { CATEGORY_SHORT_LABELS, categoriesInDeck, deckOf, type CategoryDeck } from '../categories';
import { ChoiceChips } from './components/ChoiceChips';
import { DateField } from './components/DateField';
import { FormField } from './components/FormField';
import { LocationField } from './components/LocationField';
import { FormProofMeter } from './components/FormProofMeter';
import { PhotoField } from './components/PhotoField';
import { ReceiptField } from './components/ReceiptField';
import { SpecsEditor } from './components/SpecsEditor';
import { computeFormProof } from './formProof';
import { filingSummary, identitySummary, proofSummary, serviceSummary, specsSummary, warrantySummary } from './formSummaries';
import type { AssetFormValues } from './formValues';
import { useAssetForm } from './useAssetForm';

/** The chips for the decks the account uses, plus the deck of the item's own category so editing never hides it. */
function categoryOptions(accountType: AccountType, current: AssetCategory) {
  const decks = new Set<CategoryDeck>(decksFor(accountType));
  decks.add(deckOf(current));
  return [...decks].flatMap((deck) => categoriesInDeck(deck)).map((entry) => ({ value: entry.id, label: CATEGORY_SHORT_LABELS[entry.id] }));
}
const RECORD_OPTIONS = [
  { value: '' as const, label: 'Not set' },
  ...RECORD_CLASSES.map((value) => ({ value, label: RECORD_CLASS_LABELS[value] })),
];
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
  const { data: accountType } = useAccountType();
  const { values, errors, setValue, validate } = useAssetForm(initialValues);
  const [isSaving, setIsSaving] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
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
            <FormField label="Name" value={values.name} onChangeText={(t) => setValue('name', t)} error={errors.name} placeholder='LG C3 65" OLED TV' />
          </View>
        </View>
        {registeredType ? (
          <Text style={[styles.typeLine, { color: colors.textSecondary }]}>{registeredType}</Text>
        ) : (
          <ChoiceChips options={categoryOptions(accountType ?? DEFAULT_ACCOUNT_TYPE, values.category)} selected={values.category} onSelect={(c) => setValue('category', c)} />
        )}
        <FormField label={`Price paid (${values.currency})`} value={values.purchasePrice} onChangeText={(t) => setValue('purchasePrice', t)} error={errors.purchasePrice} keyboardType="decimal-pad" placeholder="1799" />
        <DateField label="Purchase date" value={values.purchaseDate} onChange={(d) => setValue('purchaseDate', d)} error={errors.purchaseDate} />
        <LocationField
          accountType={accountType ?? DEFAULT_ACCOUNT_TYPE}
          currency={values.currency}
          value={values.location}
          onChange={(place) => setValue('location', place)}
          error={errors.location}
        />

        <View style={styles.more}>
          {showReceipt ? (
            <Disclosure title="Receipt & warranty card" summary={proofSummary(values)}>
              <ReceiptField uri={values.receiptUri} onChange={(uri) => setValue('receiptUri', uri)} />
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
            <FormField label="Brand" value={values.brand} onChangeText={(t) => setValue('brand', t)} placeholder="LG" />
            <FormField label="Model number" value={values.modelNumber} onChangeText={(t) => setValue('modelNumber', t)} autoCapitalize="characters" placeholder="OLED65C3PUA" />
            <FormField label="Serial number" value={values.serialNumber} onChangeText={(t) => setValue('serialNumber', t)} autoCapitalize="characters" autoCorrect={false} />
            <PrimaryButton label="Scan barcode or QR" variant="secondary" onPress={() => setIsScanning(true)} />
          </Disclosure>

          <Disclosure title="Warranty" summary={warrantySummary(values)} forceOpen={errors.warrantyEndDate !== undefined}>
            <FormField label="Provider (optional)" value={values.warrantyProvider} onChangeText={(t) => setValue('warrantyProvider', t)} placeholder="Manufacturer, retailer or insurer" />
            <ChoiceChips options={WARRANTY_OPTIONS} selected={warrantyMonths} onSelect={(m) => setValue('warrantyEndDate', addMonthsIso(values.purchaseDate, m))} />
            <DateField label="Warranty ends" value={values.warrantyEndDate} onChange={(d) => setValue('warrantyEndDate', d)} error={errors.warrantyEndDate} />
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
            title="Store, GST & filing"
            summary={filingSummary(values)}
            forceOpen={errors.gstPaid !== undefined || errors.workUsePct !== undefined}>
            <FormField label="Purchased from (optional)" value={values.store} onChangeText={(t) => setValue('store', t)} autoCapitalize="words" placeholder="JB Hi-Fi, Harvey Norman, Amazon" />
            <FormField label="GST shown on receipt (optional)" value={values.gstPaid} onChangeText={(t) => setValue('gstPaid', t)} error={errors.gstPaid} keyboardType="decimal-pad" placeholder="163.55" />
            <ChoiceChips options={RECORD_OPTIONS} selected={values.recordClass} onSelect={(c) => setValue('recordClass', c)} />
            {values.recordClass === 'work' ? (
              <FormField label="Work use (%)" value={values.workUsePct} onChangeText={(t) => setValue('workUsePct', t)} error={errors.workUsePct} keyboardType="number-pad" placeholder="100" />
            ) : null}
            <Text style={[styles.hint, { color: colors.textSecondary }]}>
              Your own label for filing this record. Regista does not assess tax treatment; confirm with your accountant.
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
        onClose={() => setIsScanning(false)}
        onScan={(raw) => {
          const serial = serialFromScan(raw);
          if (serial) setValue('serialNumber', serial);
          setIsScanning(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hint: { fontSize: 12, lineHeight: 17 },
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
