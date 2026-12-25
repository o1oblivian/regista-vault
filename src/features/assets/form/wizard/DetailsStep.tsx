import { Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { WORK_SPEC } from '@/domain/assets/workRecord';
import { mergeSpecRows, otherSpecRows, type CategoryField } from '@/features/assets/categoryFields';
import { AutofillNotice } from '@/features/capture/autofill/AutofillNotice';
import type { ItemAutofill } from '@/features/capture/autofill/useItemAutofill';
import type { CodeLookup } from '@/features/scan/scanTypes';
import { PlateFieldNote, type usePlateNumber } from '@/features/scan/usePlateNumber';

import { CategoryDetails } from '../components/CategoryDetails';
import { FormField } from '../components/FormField';
import { LabelCodeChips, type LabelCodeField } from '../components/LabelCodeChips';
import { SpecsEditor } from '../components/SpecsEditor';
import { WorkRecordFields } from '../components/WorkRecordFields';
import type { AssetFormState } from '../useAssetForm';
import { stepStyles as styles } from './stepStyles';

/** What the scan the form was opened with has told us, once its lookup has finished. */
export interface ScannedSource {
  code: string;
  label: string;
  lookup?: CodeLookup;
}

interface DetailsStepProps {
  form: AssetFormState;
  plate: ReturnType<typeof usePlateNumber>;
  autofill: ItemAutofill;
  /** Opens the product's page to read its details. Absent until there is something to search for. */
  onFindOnline?: () => void;
  scanned: ScannedSource | null;
  /** A plain sentence about what the scan could not read, if anything. */
  scanWarning: string | null | undefined;
  /** The category's own fields, edited in the details block instead of the free-form list. */
  detailFields: CategoryField[];
  onUseLabelCode: (field: LabelCodeField, code: string) => void;
}

/** Step five: brand, model, serial, specs and servicing. Scanned values and label codes are offered here. */
export function DetailsStep({ form, plate, autofill, onFindOnline, scanned, scanWarning, detailFields, onUseLabelCode }: DetailsStepProps) {
  const colors = useTheme();
  const { values, errors, setValue } = form;
  const work = values.recordClass === 'work';
  const ownedFields: CategoryField[] = work
    ? [...detailFields, ...Object.values(WORK_SPEC).map((key) => ({ key, label: key }))]
    : detailFields;
  return (
    <View style={styles.block}>
      {onFindOnline ? (
        <PrimaryButton label="Find details online" variant="secondary" onPress={onFindOnline} disabled={autofill.busy} />
      ) : null}
      <AutofillNotice autofill={autofill} />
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
          disabled: plate.scanning !== null || autofill.busy,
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
          disabled: plate.scanning !== null || autofill.busy,
        }}
      />
      <PlateFieldNote field="serialNumber" note={plate.note} />
      <WorkRecordFields
        part="register"
        recordClass={values.recordClass}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
      />
      <CategoryDetails
        category={values.category}
        itemType={values.itemType}
        itemName={values.name}
        scanText={scanned?.label ?? ''}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
        omitKeys={work ? [WORK_SPEC.assetTag, WORK_SPEC.assigned, WORK_SPEC.calibrationDue, WORK_SPEC.inspectionDue] : []}
      />
      {scanWarning ? <Text style={[styles.hint, { color: colors.tones.danger.foreground }]}>{scanWarning}</Text> : null}
      {scanned && scanned.label !== '' ? (
        <LabelCodeChips
          labelText={scanned.label}
          taken={[values.modelNumber, values.serialNumber, scanned.code, ...values.specs.map((row) => row.value)]}
          onUse={onUseLabelCode}
        />
      ) : null}
      {scanned ? (
        <Text style={[styles.hint, { color: colors.textSecondary }]}>
          Specs and setup steps appear here only when the code or the page listed them. Add any the scan missed.
        </Text>
      ) : null}
      <SpecsEditor
        rows={otherSpecRows(values.specs, ownedFields)}
        onChange={(rows) => setValue('specs', mergeSpecRows(values.specs, ownedFields, rows))}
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
      <WorkRecordFields
        part="schedule"
        recordClass={values.recordClass}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
      />
    </View>
  );
}
