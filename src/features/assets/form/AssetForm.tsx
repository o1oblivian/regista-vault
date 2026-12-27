import { useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Disclosure } from '@/components/Disclosure';
import { PrimaryButton } from '@/components/PrimaryButton';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useTaxRateOverrides } from '@/db/hooks';
import { categoryAllowedForFiling, categoryChoices, filingLedger } from '@/domain/account/accountType';
import { WORK_SPEC } from '@/domain/assets/workRecord';
import { suggestedTaxAmount, suggestionRate } from '@/domain/tax/taxAmount';
import { useFormExtraction } from '@/features/capture/extract/useFormExtraction';
import { SEGMENT_LABELS, findGroup, findType } from '@/features/registry/registry';
import { SerialScanModal } from '@/features/scan/components/SerialScanModal';
import { plateName, usePlateNumber } from '@/features/scan/usePlateNumber';
import { useLedger } from '@/features/subscription/usePlan';
import { errorMessage } from '@/lib/errorMessage';
import type { NewAssetInput } from '@/types/asset';

import { categoryFieldsFor, mergeSpecRows, otherSpecRows, type CategoryField } from '../categoryFields';
import { CategoryPicker } from './components/CategoryPicker';
import { DateField } from './components/DateField';
import { EditItemPhotos } from './components/EditItemPhotos';
import { FormField } from './components/FormField';
import { FormProofMeter } from './components/FormProofMeter';
import { LocationField } from './components/LocationField';
import { ParentAssetField } from './components/ParentAssetField';
import { PhotoField } from './components/PhotoField';
import { SpecsEditor } from './components/SpecsEditor';
import { WorkRecordFields } from './components/WorkRecordFields';
import { StoreField } from './components/StoreField';
import { type EditFocus } from './editFocus';
import { WRONG_CATEGORY } from './formChoices';
import { computeFormProof } from './formProof';
import { specsSummary } from './formSummaries';
import { firstErrorMessage, formErrors, purchaseDatePatch, type AssetFormValues } from './formValues';
import { IdentitySection } from './sections/IdentitySection';
import { ReceiptSection } from './sections/ReceiptSection';
import { ServiceSection } from './sections/ServiceSection';
import { TaxClaimSection } from './sections/TaxClaimSection';
import { WarrantySection } from './sections/WarrantySection';
import { useAssetForm } from './useAssetForm';
import { useTaxPrefill } from './useTaxPrefill';
import { useCategorySuggestions } from './useCategorySuggestions';
import { FocusAnchor, useEditFocus, type EditContentHandle, type EditScrollHandle } from './useEditFocus';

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
  const { data: rateOverrides } = useTaxRateOverrides();
  const account = useLedger();
  const form = useAssetForm(initialValues);
  useTaxPrefill(form);
  const { values, errors, setValue, validate } = form;
  const extraction = useFormExtraction(form);
  const plate = usePlateNumber((field, value) => setValue(field, value));
  const [isSaving, setIsSaving] = useState(false);
  const ledger = filingLedger(account, values.recordClass);
  const categoryOptions = categoryChoices(ledger, values.category || initialValues.category);
  const suggestions = useCategorySuggestions({
    name: values.name,
    brand: values.brand,
    modelNumber: values.modelNumber,
    itemType: values.itemType,
    label: '',
    allowed: categoryOptions.map((option) => option.value),
    excludeId: assetId,
    // An existing item was filed on purpose; what it was last filed under is no reason to move it.
    useMemory: !assetId,
  });
  // On an existing item only a clear, different answer is worth raising. A new one lists the likely matches.
  const shownSuggestions = assetId
    ? suggestions.filter((suggestion) => suggestion.best && suggestion.category !== values.category)
    : suggestions;
  const hasErrors = Object.values(errors).some(Boolean);
  const insets = useSafeAreaInsets();
  const proof = computeFormProof(values);
  const type = findType(values.itemType);
  const group = findGroup(type?.group);
  const registeredType = type && group ? `${SEGMENT_LABELS[group.segment]}  ·  ${group.label}  ·  ${type.label}` : null;
  // The category's own fields (an IMEI, a size) are edited above; the free-form list holds only the rest.
  const detailFields = categoryFieldsFor(values.category, values.itemType, [values.name]);
  const work = values.recordClass === 'work';
  const ownedFields: CategoryField[] = [
    ...detailFields,
    { key: 'Source', label: 'Source URL' },
    ...(work ? Object.values(WORK_SPEC).map((key) => ({ key, label: key })) : []),
  ];
  const extraSpecs = otherSpecRows(values.specs, ownedFields);
  const [choosingCategory, setChoosingCategory] = useState(values.category === '' || focus === 'category');
  const [namingAgain, setNamingAgain] = useState(values.secondName.trim() !== '' || focus === 'secondName');
  const [addingSpec, setAddingSpec] = useState(false);
  const chosenCategory = categoryOptions.find((option) => option.value === values.category)?.label;
  const specRowsHaveText = extraSpecs.some((row) => row.key.trim() !== '' || row.value.trim() !== '');
  const scrollRef = useRef<EditScrollHandle>(null);
  const contentRef = useRef<EditContentHandle>(null);
  const targeting = useEditFocus(focus, scrollRef, contentRef);

  const save = async () => {
    const input = validate();
    if (!input) {
      // Each field is marked, but the first one may be out of sight further up the page, so the problem is said aloud.
      Alert.alert('Check the form', firstErrorMessage(formErrors(form.current())) ?? 'Some details need another look.');
      return;
    }
    if (!categoryAllowedForFiling(account, input.recordClass ?? '', input.category, initialValues.category)) {
      Alert.alert('Category stays on this plan', WRONG_CATEGORY);
      return;
    }
    setIsSaving(true);
    try {
      await onSubmit(input);
    } catch (error) {
      Alert.alert('Could not save', errorMessage(error));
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
            autoCapitalize="sentences"
            value={values.name}
            onChangeText={(t) => setValue('name', t)}
            error={errors.name}
          />
        </FocusAnchor>
        {assetId && (namingAgain || values.secondName.trim() !== '') ? (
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
        ) : assetId ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add another name" hitSlop={LINK_HIT_SLOP} onPress={() => setNamingAgain(true)}>
            <Text style={[styles.addLine, { color: colors.accent }]}>Add another name</Text>
          </Pressable>
        ) : null}
        <FocusAnchor name="category" active={focus === 'category'} handles={targeting}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category</Text>
          {registeredType ? (
            <Text style={[styles.typeLine, { color: colors.textSecondary }]}>{registeredType}</Text>
          ) : choosingCategory || !chosenCategory ? (
            <CategoryPicker
              options={categoryOptions}
              selected={values.category === '' ? undefined : values.category}
              onSelect={(c) => {
                setValue('category', c);
                setChoosingCategory(false);
              }}
              suggestions={shownSuggestions}
            />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Category ${chosenCategory}. Change it.`}
              onPress={() => setChoosingCategory(true)}
              style={styles.categoryRow}>
              <Text style={[styles.categoryValue, { color: colors.text }]}>{chosenCategory}</Text>
              <Text style={[styles.addLine, { color: colors.accent }]}>Change</Text>
            </Pressable>
          )}
        </FocusAnchor>
        {values.category === 'accessories' || values.parentAssetId !== '' ? (
          <ParentAssetField value={values.parentAssetId} onChange={(parentAssetId) => setValue('parentAssetId', parentAssetId)} itemId={assetId} />
        ) : null}
        <IdentitySection form={form} focus={focus} targeting={targeting} plate={plate} />
        <FocusAnchor name="price" active={focus === 'price'} handles={targeting}>
          <FormField
            inputRef={targeting.bindInput.price}
            label={`Price paid (${values.currency})`}
            value={values.purchasePrice}
            onChangeText={(t) => {
              setValue('purchasePrice', t);
              const taxCode = values.taxRegion === '' ? values.currency : values.taxRegion;
              const rate = suggestionRate(values.taxRate, taxCode, rateOverrides ?? {});
              if (rate === null) return;
              const next = suggestedTaxAmount(t, values.priceTax, taxCode, rate);
              if (next !== null) setValue('gstPaid', next);
            }}
            error={errors.purchasePrice}
            keyboardType="decimal-pad"
          />
        </FocusAnchor>
        <DateField label="Purchase date" value={values.purchaseDate} onChange={(d) => form.setMany(purchaseDatePatch(form.current(), d))} error={errors.purchaseDate} />
        <StoreField
          store={values.store}
          specs={values.specs}
          onStore={(text) => setValue('store', text)}
          onSpecs={(specs) => setValue('specs', specs)}
        />
        <TaxClaimSection
          form={form}
          focus={focus}
          targeting={targeting}
          account={account}
          initialRecordClass={initialValues.recordClass}
        />
        <FocusAnchor name="location" active={focus === 'location'} handles={targeting}>
          <WorkRecordFields
            part="register"
            recordClass={values.recordClass}
            rows={values.specs}
            onChange={(rows) => setValue('specs', rows)}
          />
          <LocationField
            accountType={account}
            recordClass={values.recordClass}
            currency={values.currency}
            value={values.location}
            onChange={(place) => setValue('location', place)}
            error={errors.location}
            inputRef={targeting.bindInput.location}
            showInfo={false}
          />
        </FocusAnchor>

        <View style={styles.more}>
          {showReceipt ? <ReceiptSection form={form} extraction={extraction} /> : null}

          <WarrantySection form={form} focus={focus} targeting={targeting} />

          <ServiceSection form={form} focus={focus} targeting={targeting} />

          {specRowsHaveText || addingSpec ? (
            <Disclosure title="Specifications" summary={specsSummary({ ...values, specs: extraSpecs })} defaultOpen={addingSpec}>
              <SpecsEditor
                rows={extraSpecs}
                onChange={(rows) => setValue('specs', mergeSpecRows(values.specs, ownedFields, rows))}
              />
            </Disclosure>
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel="Add a specification" hitSlop={LINK_HIT_SLOP} onPress={() => setAddingSpec(true)}>
              <Text style={[styles.addLine, { color: colors.accent }]}>Add a specification</Text>
            </Pressable>
          )}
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
        isWanted={plate.wants}
        wantedName={plateName(plate.scanning)}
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
  more: { marginTop: Spacing.two },
  typeLine: { fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  addLine: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: Control.height },
  categoryValue: { fontSize: 16 },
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
