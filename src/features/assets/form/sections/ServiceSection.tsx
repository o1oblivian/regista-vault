import { Disclosure } from '@/components/Disclosure';
import { DEFAULT_TIME, normalizeTime } from '@/domain/reminders/reminderSchedule';
import { TimeField } from '@/features/reminders/components/TimeField';
import { isValidIsoDate } from '@/lib/dates';

import { DateField } from '../components/DateField';
import { FormField } from '../components/FormField';
import { WorkRecordFields } from '../components/WorkRecordFields';
import { editFocusOpens } from '../editFocus';
import { serviceSummary } from '../formSummaries';
import { FocusAnchor } from '../useEditFocus';
import type { SectionProps } from './sectionShared';

/** How often the item is serviced, when it is next due and any notes. */
export function ServiceSection({ form, focus, targeting }: SectionProps) {
  const { values, errors, setValue } = form;
  const opened = editFocusOpens(focus);
  return (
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
      <DateField
        label="Next service"
        value={values.nextServiceDate}
        onChange={(d) => {
          setValue('nextServiceDate', d);
          if (!d) setValue('nextServiceTime', '');
          else if (!normalizeTime(form.current().nextServiceTime)) setValue('nextServiceTime', DEFAULT_TIME);
        }}
        error={errors.nextServiceDate}
        clearable
      />
      {isValidIsoDate(values.nextServiceDate) ? (
        <TimeField
          label="Next service time"
          value={normalizeTime(values.nextServiceTime) ?? DEFAULT_TIME}
          onChange={(time) => setValue('nextServiceTime', time)}
        />
      ) : null}
      <WorkRecordFields
        part="schedule"
        recordClass={values.recordClass}
        rows={values.specs}
        onChange={(rows) => setValue('specs', rows)}
      />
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
  );
}
