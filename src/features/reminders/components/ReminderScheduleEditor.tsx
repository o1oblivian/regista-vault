import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Radius, Spacing, useTheme } from '@/core/theme';
import {
  describeOffset,
  formatTimeLabel,
  MAX_QUICK_TIMES,
  MAX_STAGES,
  stageRoles,
  type ReminderSchedule,
} from '@/domain/reminders/reminderSchedule';
import { haptics } from '@/lib/haptics';

import { TimeField } from './TimeField';

/** Day counts always offered as a tap, so the common cadences never need typing. Others a service has are added. */
const PRESET_DAYS = [14, 7, 3, 2, 1, 0];

interface ReminderScheduleEditorProps {
  /** The complete schedule being edited. */
  draft: ReminderSchedule;
  onChange: (next: ReminderSchedule) => void;
  /** A stage whose time opens straight away, for a screen reached from a "Custom time…" button. */
  focusOffset?: number;
  /** Offers "Use default time" on a stage. Only the global schedule can go back to a plain default. */
  allowStageReset?: boolean;
}

function dayLabel(offset: number): string {
  return offset === 0 ? 'Day of' : `${offset} ${offset === 1 ? 'day' : 'days'}`;
}

function Chip({
  label,
  accessibilityLabel,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.select();
        onPress();
      }}
      style={[
        styles.chip,
        { borderColor: selected ? colors.inverse : colors.border },
        selected && { backgroundColor: colors.inverse },
        disabled && styles.disabled,
      ]}>
      <Text style={[styles.chipLabel, { color: selected ? colors.onInverse : colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

function Heading({ children }: { children: string }) {
  const colors = useTheme();
  return <Text style={[styles.heading, { color: colors.textMuted }]}>{children}</Text>;
}

/**
 * The reminder cadence, laid out to change. It edits a whole schedule and knows nothing about where that is
 * saved, so the same screen section serves the global defaults in Settings and one service's own reminders.
 */
export function ReminderScheduleEditor({ draft, onChange, focusOffset, allowStageReset = false }: ReminderScheduleEditorProps) {
  const colors = useTheme();
  const [open, setOpen] = useState<string | null>(focusOffset === undefined ? null : `stage:${focusOffset}`);

  const days = [...new Set([...PRESET_DAYS, ...draft.offsets])].sort((a, b) => b - a);
  const hasPrompt = stageRoles(draft.offsets).some((stage) => stage.role === 'prompt');
  const toggleOpen = (key: string) => setOpen((current) => (current === key ? null : key));

  const toggleDay = (offset: number) => {
    const on = draft.offsets.includes(offset);
    // One stage always stays on, or the service would never remind.
    if (on && draft.offsets.length === 1) return;
    if (!on && draft.offsets.length >= MAX_STAGES) return;
    const offsets = on ? draft.offsets.filter((value) => value !== offset) : [...draft.offsets, offset].sort((a, b) => b - a);
    onChange({ ...draft, offsets });
  };

  const setStageTime = (offset: number, time: string) =>
    onChange({ ...draft, stageTimes: { ...draft.stageTimes, [String(offset)]: time } });

  const clearStageTime = (offset: number) => {
    const stageTimes = { ...draft.stageTimes };
    delete stageTimes[String(offset)];
    onChange({ ...draft, stageTimes });
  };

  const setQuickTime = (index: number, time: string) =>
    onChange({ ...draft, quickTimes: draft.quickTimes.map((value, at) => (at === index ? time : value)) });

  const removeQuickTime = (index: number) => {
    if (draft.quickTimes.length === 1) return;
    onChange({ ...draft, quickTimes: draft.quickTimes.filter((_, at) => at !== index) });
    setOpen(null);
  };

  const addQuickTime = () => {
    if (draft.quickTimes.length >= MAX_QUICK_TIMES) return;
    const fallback = ['07:00', '09:00', '13:00', '18:00'].find((time) => !draft.quickTimes.includes(time)) ?? '12:00';
    onChange({ ...draft, quickTimes: [...draft.quickTimes, fallback] });
    setOpen(`quick:${draft.quickTimes.length}`);
  };

  return (
    <View style={styles.root}>
      <Heading>Days before it is due</Heading>
      <View style={styles.chips}>
        {days.map((offset) => {
          const selected = draft.offsets.includes(offset);
          return (
            <Chip
              key={offset}
              label={dayLabel(offset)}
              accessibilityLabel={describeOffset(offset)}
              selected={selected}
              disabled={!selected && draft.offsets.length >= MAX_STAGES}
              onPress={() => toggleDay(offset)}
            />
          );
        })}
      </View>
      <Text style={[styles.note, { color: colors.textMuted }]}>Up to {MAX_STAGES} reminders for each service.</Text>

      <Heading>Time of day</Heading>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open === 'default' }}
        onPress={() => toggleOpen('default')}
        style={[styles.line, { borderTopColor: colors.border }]}>
        <Text style={[styles.lineTitle, { color: colors.text }]}>Default time</Text>
        <Text style={[styles.lineValue, { color: colors.textSecondary }]}>{formatTimeLabel(draft.defaultTime)}</Text>
      </Pressable>
      {open === 'default' ? (
        <TimeField label="Default reminder time" value={draft.defaultTime} onChange={(time) => onChange({ ...draft, defaultTime: time })} />
      ) : null}

      {draft.offsets.map((offset) => {
        const key = `stage:${offset}`;
        const own = draft.stageTimes[String(offset)];
        const time = own ?? draft.defaultTime;
        return (
          <View key={key}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${describeOffset(offset)} time, ${formatTimeLabel(time)}`}
              accessibilityState={{ expanded: open === key }}
              onPress={() => toggleOpen(key)}
              style={[styles.line, { borderTopColor: colors.border }]}>
              <Text style={[styles.lineTitle, { color: colors.text }]}>{describeOffset(offset)}</Text>
              <Text style={[styles.lineValue, { color: own ? colors.text : colors.textSecondary }]}>
                {formatTimeLabel(time)}
                {own ? '' : ' · default'}
              </Text>
            </Pressable>
            {open === key ? (
              <View>
                <TimeField label={`${describeOffset(offset)} time`} value={time} onChange={(next) => setStageTime(offset, next)} />
                {allowStageReset && own ? (
                  <Pressable accessibilityRole="button" onPress={() => clearStageTime(offset)} style={styles.reset}>
                    <Text style={[styles.resetLabel, { color: colors.accent }]}>Use the default time</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}

      {hasPrompt ? (
        <>
          <Heading>Quick times on the reminder before</Heading>
          <View style={styles.chips}>
            {draft.quickTimes.map((time, index) => (
              <Chip
                key={`${time}:${index}`}
                label={formatTimeLabel(time)}
                accessibilityLabel={`Quick time ${formatTimeLabel(time)}`}
                selected={open === `quick:${index}`}
                onPress={() => toggleOpen(`quick:${index}`)}
              />
            ))}
            {draft.quickTimes.length < MAX_QUICK_TIMES ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add a quick time"
                onPress={addQuickTime}
                style={[styles.chip, { borderColor: colors.border, borderStyle: 'dashed' }]}>
                <Text style={[styles.chipLabel, { color: colors.textSecondary }]}>+ Add</Text>
              </Pressable>
            ) : null}
          </View>
          {draft.quickTimes.map((time, index) =>
            open === `quick:${index}` ? (
              <View key={`edit:${index}`}>
                <TimeField label="Quick time" value={time} onChange={(next) => setQuickTime(index, next)} />
                {draft.quickTimes.length > 1 ? (
                  <Pressable accessibilityRole="button" onPress={() => removeQuickTime(index)} style={styles.reset}>
                    <Text style={[styles.resetLabel, { color: colors.danger }]}>Remove this time</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null
          )}
          <Text style={[styles.note, { color: colors.textMuted }]}>
            {'These become buttons on that reminder, plus “Custom time…”. Tap one to set the last reminder to that time.'}
            {Platform.OS === 'android' ? ' Android shows three buttons, so only the first two appear next to “Custom time…”.' : ''}
          </Text>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.two },
  heading: { fontSize: 11, fontWeight: '700', letterSpacing: 1.4, textTransform: 'uppercase', marginTop: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { minHeight: 36, paddingHorizontal: 14, justifyContent: 'center', borderRadius: Radius.pill, borderWidth: 1 },
  chipLabel: { fontSize: 13, fontWeight: '600' },
  disabled: { opacity: 0.4 },
  note: { fontSize: 12, lineHeight: 17 },
  line: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  lineTitle: { fontSize: 15, flexShrink: 1 },
  lineValue: { fontSize: 14, fontVariant: ['tabular-nums'] },
  reset: { minHeight: 40, justifyContent: 'center' },
  resetLabel: { fontSize: 14, fontWeight: '600' },
});
