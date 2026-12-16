import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import {
  DEPRECIATION_CHOICES,
  WORK_SPEC,
  type DepreciationChoice,
} from '@/domain/assets/workRecord';
import { specValue, withSpecValue } from '@/features/assets/categoryFields';
import { addDaysIso, todayIso } from '@/lib/dates';

import { newSpecRow, type SpecRow } from '../formValues';
import { ChoiceChips } from './ChoiceChips';
import { DateField } from './DateField';
import { FormField } from './FormField';

interface WorkRecordFieldsProps {
  recordClass: string;
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
  /** Register facts, the service schedule, or both. */
  part?: 'register' | 'schedule' | 'both';
}

function write(rows: SpecRow[], key: string, value: string): SpecRow[] {
  return withSpecValue(rows, key, value, newSpecRow);
}

/** Asset tag, assignee, supplier and the calibration schedule for an item filed as Work / Business. */
export function WorkRecordFields({ recordClass, rows, onChange, part = 'both' }: WorkRecordFieldsProps) {
  const colors = useTheme();
  if (recordClass !== 'work') return null;
  const showRegister = part !== 'schedule';
  const showSchedule = part !== 'register';
  const depreciation = specValue(rows, WORK_SPEC.depreciation);

  const setEvery = (everyKey: string, dueKey: string, typed: string) => {
    const digits = typed.replace(/\D/g, '').slice(0, 4);
    let next = write(rows, everyKey, digits);
    const days = /^[1-9]\d{0,3}$/.test(digits) ? Number(digits) : 0;
    if (days >= 1 && days <= 3650 && specValue(next, dueKey).trim() === '') {
      next = write(next, dueKey, addDaysIso(todayIso(), days));
    }
    onChange(next);
  };

  return (
    <View style={styles.block}>
      {showRegister ? (
        <>
          <Text style={[styles.heading, { color: colors.textSecondary }]}>Business register</Text>
          <FormField
            label="Asset tag / internal ID"
            value={specValue(rows, WORK_SPEC.assetTag)}
            onChangeText={(text) => onChange(write(rows, WORK_SPEC.assetTag, text))}
            autoCapitalize="characters"
            placeholder="AT-0142"
          />
          <FormField
            label="Assigned staff / department"
            value={specValue(rows, WORK_SPEC.assigned)}
            onChangeText={(text) => onChange(write(rows, WORK_SPEC.assigned, text))}
            placeholder="Workshop, Alex Chen"
          />
          <FormField
            label="Supplier ABN"
            value={specValue(rows, WORK_SPEC.abn)}
            onChangeText={(text) => onChange(write(rows, WORK_SPEC.abn, text.replace(/[^\d\s]/g, '')))}
            keyboardType="number-pad"
            placeholder="12 345 678 901"
          />
          <FormField
            label="Invoice number"
            value={specValue(rows, WORK_SPEC.invoice)}
            onChangeText={(text) => onChange(write(rows, WORK_SPEC.invoice, text))}
            autoCapitalize="characters"
            placeholder="INV-1044"
          />
          <Text style={[styles.heading, { color: colors.textSecondary }]}>Depreciation</Text>
          <ChoiceChips
            wrap
            columns={2}
            options={DEPRECIATION_CHOICES.map((value) => ({ value, label: value }))}
            selected={DEPRECIATION_CHOICES.find((choice) => choice === depreciation)}
            onSelect={(value: DepreciationChoice) => onChange(write(rows, WORK_SPEC.depreciation, depreciation === value ? '' : value))}
          />
        </>
      ) : null}
      {showSchedule ? (
        <>
          <Text style={[styles.heading, { color: colors.textSecondary }]}>Calibration</Text>
          <FormField
            label="Calibration every (days)"
            value={specValue(rows, WORK_SPEC.calibrationEvery)}
            onChangeText={(text) => setEvery(WORK_SPEC.calibrationEvery, WORK_SPEC.calibrationDue, text)}
            keyboardType="number-pad"
            placeholder="365"
          />
          <DateField
            label="Calibration due"
            value={specValue(rows, WORK_SPEC.calibrationDue)}
            onChange={(date) => onChange(write(rows, WORK_SPEC.calibrationDue, date))}
            clearable
          />
          <Text style={[styles.heading, { color: colors.textSecondary }]}>Safety inspection</Text>
          <FormField
            label="Inspection every (days)"
            value={specValue(rows, WORK_SPEC.inspectionEvery)}
            onChangeText={(text) => setEvery(WORK_SPEC.inspectionEvery, WORK_SPEC.inspectionDue, text)}
            keyboardType="number-pad"
            placeholder="365"
          />
          <DateField
            label="Inspection due"
            value={specValue(rows, WORK_SPEC.inspectionDue)}
            onChange={(date) => onChange(write(rows, WORK_SPEC.inspectionDue, date))}
            clearable
          />
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  heading: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.2, textTransform: 'uppercase', marginTop: Spacing.one },
});
