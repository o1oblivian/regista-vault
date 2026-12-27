import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { useTheme } from '@/core/theme';
import { WORK_SPEC } from '@/domain/assets/workRecord';
import {
  mergeSpecRows,
  otherSpecRows,
  specValue,
  withSpecValue,
  type CategoryField,
} from '@/features/assets/categoryFields';
import { AutofillNotice } from '@/features/capture/autofill/AutofillNotice';
import type { ItemAutofill } from '@/features/capture/autofill/useItemAutofill';
import type { CodeLookup } from '@/features/scan/scanTypes';
import { PlateFieldNote, type usePlateNumber } from '@/features/scan/usePlateNumber';

import { CategoryDetails } from '../components/CategoryDetails';
import { FormField } from '../components/FormField';
import { LabelCodeChips, type LabelCodeField } from '../components/LabelCodeChips';
import { MoreToggle } from '../components/MoreToggle';
import { ParentAssetField } from '../components/ParentAssetField';
import { SpecsEditor } from '../components/SpecsEditor';
import { WorkRecordFields } from '../components/WorkRecordFields';
import { shouldShowMoreDetails } from '../fieldGates';
import { newSpecRow } from '../formValues';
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
  /** Called when the banner above the fields changes height, so the scroll position can follow it. */
  onContentShift?: (delta: number) => void;
}

/**
 * Step five: the facts worth reading first. Brand, model, an accessory's main item and the source link stay at the
 * top; colour, size, material, compatibility, custom specs and the setup guide wait under More details unless they
 * already hold a value or autofill confirmed one. Business register fields only appear for a Work item.
 */
export function DetailsStep({ form, plate, autofill, onFindOnline, scanned, scanWarning, detailFields, onUseLabelCode, onContentShift }: DetailsStepProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const { values, setValue } = form;
  const work = values.recordClass === 'work';
  const noticeHeight = useRef(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const ownedFields: CategoryField[] = [
    ...detailFields,
    { key: 'Source', label: t('wizard.sourceUrl') },
    ...(work ? Object.values(WORK_SPEC).map((key) => ({ key, label: key })) : []),
  ];
  const source = specValue(values.specs, 'Source');
  const filled = autofill.state.status === 'filled' ? autofill.state.filled : [];
  const extraRows = otherSpecRows(values.specs, ownedFields);
  const autoMore =
    shouldShowMoreDetails({ specs: values.specs, filled }) ||
    extraRows.some((row) => row.key.trim() !== '' && row.value.trim() !== '') ||
    values.serviceNotes.trim() !== '';
  const showMore = moreOpen || autoMore;
  const omitKeys = work ? Object.values(WORK_SPEC) : [];

  return (
    <View style={styles.block}>
      {onFindOnline ? (
        <PrimaryButton label={t('wizard.findDetailsOnline')} variant="secondary" onPress={onFindOnline} disabled={autofill.busy} />
      ) : null}
      <View
        collapsable={false}
        onLayout={(event) => {
          const height = event.nativeEvent.layout.height;
          const delta = height - noticeHeight.current;
          noticeHeight.current = height;
          if (delta !== 0) onContentShift?.(delta);
        }}>
        <AutofillNotice autofill={autofill} />
      </View>
      <FormField label={t('wizard.brandLabel')} value={values.brand} onChangeText={(text) => setValue('brand', text)} />
      <FormField
        label={t('wizard.modelNumber')}
        value={values.modelNumber}
        onChangeText={(text) => {
          plate.clear('modelNumber');
          setValue('modelNumber', text);
        }}
        autoCapitalize="characters"
        pin={{
          label: t('wizard.scanModelNumber'),
          onPress: () => plate.pick('modelNumber'),
          disabled: plate.scanning !== null || autofill.busy,
        }}
      />
      <PlateFieldNote field="modelNumber" note={plate.note} />
      {values.category === 'accessories' || values.parentAssetId !== '' ? (
        <ParentAssetField value={values.parentAssetId} onChange={(parentAssetId) => setValue('parentAssetId', parentAssetId)} />
      ) : null}
      {source.trim() !== '' ? (
        <FormField
          label={t('wizard.sourceUrl')}
          value={source}
          onChangeText={(text) => setValue('specs', withSpecValue(values.specs, 'Source', text, newSpecRow))}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
      ) : null}
      <FormField
        label={t('wizard.serialNumber')}
        value={values.serialNumber}
        onChangeText={(text) => {
          plate.clear('serialNumber');
          setValue('serialNumber', text);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        pin={{
          label: t('wizard.scanSerialNumber'),
          onPress: () => plate.pick('serialNumber'),
          disabled: plate.scanning !== null || autofill.busy,
        }}
      />
      <PlateFieldNote field="serialNumber" note={plate.note} />
      <CategoryDetails
        category={values.category}
        itemType={values.itemType}
        itemName={values.name}
        scanText={scanned?.label ?? ''}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
        omitKeys={omitKeys}
        group="primary"
      />
      <WorkRecordFields
        part="register"
        recordClass={values.recordClass}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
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
          {t('wizard.detailsHint')}
        </Text>
      ) : null}
      {autoMore ? null : <MoreToggle label={t('wizard.moreDetails')} open={moreOpen} onPress={() => setMoreOpen((open) => !open)} />}
      {showMore ? (
        <>
          <CategoryDetails
            category={values.category}
            itemType={values.itemType}
            itemName={values.name}
            scanText={scanned?.label ?? ''}
            rows={values.specs}
            onChange={(rows) => setValue('specs', rows)}
            omitKeys={omitKeys}
            group="secondary"
          />
          <SpecsEditor
            rows={extraRows}
            onChange={(rows) => setValue('specs', mergeSpecRows(values.specs, ownedFields, rows))}
          />
          <FormField
            label={t('wizard.setupGuide')}
            value={values.serviceNotes}
            onChangeText={(text) => setValue('serviceNotes', text)}
            multiline
          />
        </>
      ) : null}
    </View>
  );
}
