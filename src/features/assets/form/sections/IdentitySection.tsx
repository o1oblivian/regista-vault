import { useState } from 'react';

import { Disclosure } from '@/components/Disclosure';
import { WORK_SPEC } from '@/domain/assets/workRecord';
import { categoryFieldsFor, specValue, withSpecValue } from '@/features/assets/categoryFields';
import { PlateFieldNote, type usePlateNumber } from '@/features/scan/usePlateNumber';

import { CategoryDetails } from '../components/CategoryDetails';
import { FormField } from '../components/FormField';
import { MoreToggle } from '../components/MoreToggle';
import { isSecondaryFieldKey, shouldShowMoreDetails } from '../fieldGates';
import { identitySummary } from '../formSummaries';
import { newSpecRow } from '../formValues';
import { FocusAnchor } from '../useEditFocus';
import type { SectionProps } from './sectionShared';

/** Brand, model, source and serial number, each with a scan button, and the category's own details. */
export function IdentitySection({
  form,
  focus,
  targeting,
  plate,
}: SectionProps & { plate: ReturnType<typeof usePlateNumber> }) {
  const { values, setValue } = form;
  const [moreOpen, setMoreOpen] = useState(false);
  const source = specValue(values.specs, 'Source');
  const autoMore = shouldShowMoreDetails({ specs: values.specs });
  const hasSecondary = categoryFieldsFor(values.category, values.itemType, [values.name]).some((field) =>
    isSecondaryFieldKey(field.key)
  );
  const showMore = moreOpen || autoMore;
  const omitKeys =
    values.recordClass === 'work'
      ? [WORK_SPEC.assetTag, WORK_SPEC.assigned, WORK_SPEC.calibrationDue, WORK_SPEC.inspectionDue]
      : [];
  return (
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
      {source.trim() !== '' ? (
        <FormField
          label="Source URL"
          value={source}
          onChangeText={(t) => setValue('specs', withSpecValue(values.specs, 'Source', t, newSpecRow))}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />
      ) : null}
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
      <CategoryDetails
        category={values.category}
        itemType={values.itemType}
        itemName={values.name}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
        omitKeys={omitKeys}
        group="primary"
      />
      {hasSecondary && !autoMore ? (
        <MoreToggle label="More details" open={moreOpen} onPress={() => setMoreOpen((open) => !open)} />
      ) : null}
      {hasSecondary && showMore ? (
        <CategoryDetails
          category={values.category}
          itemType={values.itemType}
          itemName={values.name}
          rows={values.specs}
          onChange={(rows) => setValue('specs', rows)}
          omitKeys={omitKeys}
          group="secondary"
        />
      ) : null}
    </Disclosure>
  );
}
