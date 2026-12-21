import { Disclosure } from '@/components/Disclosure';
import { WORK_SPEC } from '@/domain/assets/workRecord';
import { PlateFieldNote, type usePlateNumber } from '@/features/scan/usePlateNumber';

import { CategoryDetails } from '../components/CategoryDetails';
import { FormField } from '../components/FormField';
import { identitySummary } from '../formSummaries';
import { FocusAnchor } from '../useEditFocus';
import type { SectionProps } from './sectionShared';

/** Brand, model and serial number, each with a scan button, and the category's own details. */
export function IdentitySection({
  form,
  focus,
  targeting,
  plate,
}: SectionProps & { plate: ReturnType<typeof usePlateNumber> }) {
  const { values, setValue } = form;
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
        omitKeys={
          values.recordClass === 'work'
            ? [WORK_SPEC.assetTag, WORK_SPEC.assigned, WORK_SPEC.calibrationDue, WORK_SPEC.inspectionDue]
            : []
        }
      />
    </Disclosure>
  );
}
