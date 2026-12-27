import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { clockFromTime, timeFromClock, type Meridiem } from '@/domain/reminders/reminderSchedule';
import { haptics } from '@/lib/haptics';

interface TimeFieldProps {
  /** `HH:mm`, 24 hour. */
  value: string;
  /** Called with a real `HH:mm` as soon as the hour, minute and AM or PM make a time of day. */
  onChange: (next: string) => void;
  /** Names the field for screen readers, such as "Reminder time". */
  label: string;
  error?: string;
}

function digits(value: string): string {
  return value.replace(/\D/g, '').slice(0, 2);
}

/**
 * The one time control: hour, minute and AM or PM, in a single row of equal height, with HOUR and MINUTE
 * under the boxes. It is typed, needs no native picker, and looks the same on the phone and the web.
 */
export function TimeField({ value, onChange, label, error }: TimeFieldProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const [draft, setDraft] = useState(() => clockFromTime(value));
  const [synced, setSynced] = useState(value);
  const [ownError, setOwnError] = useState<string | undefined>();

  // A time that changed from outside, such as a reset, replaces what is shown. Our own edits are already in step.
  if (value !== synced) {
    setSynced(value);
    setDraft(clockFromTime(value));
    setOwnError(undefined);
  }

  const change = (next: { hour: string; minute: string; meridiem: Meridiem }) => {
    setDraft(next);
    const time = timeFromClock(next.hour, next.minute, next.meridiem);
    setOwnError(time ? undefined : t('settings.timeError'));
    if (time) {
      setSynced(time);
      onChange(time);
    }
  };

  const shown = error ?? ownError;
  const borderColor = shown ? colors.danger : colors.border;

  return (
    <View accessibilityLabel={label} style={styles.root}>
      <View style={styles.face}>
        <View style={styles.part}>
          <View style={[styles.box, { borderColor }]}>
            <TextInput
              accessibilityLabel={`${label} ${t('settings.timeHour')}`}
              value={draft.hour}
              onChangeText={(next) => change({ ...draft, hour: digits(next) })}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={2}
              selectTextOnFocus
              placeholder="9"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text }]}
            />
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t('settings.timeHour')}</Text>
        </View>
        <Text style={[styles.colon, { color: colors.textSecondary }]}>:</Text>
        <View style={styles.part}>
          <View style={[styles.box, { borderColor }]}>
            <TextInput
              accessibilityLabel={`${label} ${t('settings.timeMinute')}`}
              value={draft.minute}
              onChangeText={(next) => change({ ...draft, minute: digits(next) })}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={2}
              selectTextOnFocus
              placeholder="00"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text }]}
            />
          </View>
          <Text style={[styles.caption, { color: colors.textMuted }]}>{t('settings.timeMinute')}</Text>
        </View>
        <View style={[styles.meridiem, { borderColor }]}>
          {(['AM', 'PM'] as const).map((half, index) => {
            const selected = half === draft.meridiem;
            return (
              <Pressable
                key={half}
                accessibilityRole="radio"
                accessibilityLabel={`${label} ${half}`}
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  haptics.select();
                  change({ ...draft, meridiem: half });
                }}
                style={[
                  styles.half,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                  selected && { backgroundColor: colors.inverse },
                ]}>
                <Text style={[styles.halfLabel, { color: selected ? colors.onInverse : colors.textSecondary }]}>{half}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      {shown ? <Text style={[styles.error, { color: colors.tones.danger.foreground }]}>{shown}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.two },
  face: { flexDirection: 'row', alignItems: 'flex-start', gap: Control.gap },
  part: { flex: 1, gap: Spacing.two },
  box: { height: Control.height, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center', overflow: 'hidden' },
  input: {
    height: Control.height,
    fontSize: 28,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    textAlignVertical: 'center',
    padding: 0,
  },
  caption: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.2, textTransform: 'uppercase', textAlign: 'center' },
  colon: { fontSize: 28, lineHeight: Control.height, height: Control.height },
  meridiem: { height: Control.height, width: Control.height, borderWidth: StyleSheet.hairlineWidth, alignSelf: 'flex-start' },
  half: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  halfLabel: { fontFamily: LABEL_FONT, fontSize: 13, letterSpacing: 0.6 },
  error: { fontSize: 12 },
});
