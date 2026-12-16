import { SymbolView } from 'expo-symbols';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RedRule } from '@/components/RedRule';
import { SheetModal } from '@/components/SheetModal';
import { useRipple } from '@/components/useRipple';
import { Control, DISPLAY_FONT, LABEL_FONT, SERIF_FONT, Spacing, Typography, useTheme } from '@/core/theme';
import {
  FIRST_YEAR,
  MONTH_LABELS,
  addMonths,
  lastCalendarYear,
  monthCells,
  weekStart,
  weekdayHeaders,
  yearBlock,
} from '@/lib/calendar';
import { formatShortDate, isValidIsoDate, parseIsoDate, todayIso } from '@/lib/dates';
import { haptics } from '@/lib/haptics';

type Mode = 'days' | 'months' | 'years';

const CELL_HEIGHT = 44;

interface DateCalendarProps {
  visible: boolean;
  label: string;
  /** ISO `YYYY-MM-DD`, or empty when nothing is chosen yet. */
  value: string;
  /** Days before this one (ISO `YYYY-MM-DD`) are shown dimmed and cannot be picked, such as for a date to come. */
  minDate?: string;
  onClose: () => void;
  onSelect: (isoDate: string) => void;
}

/**
 * The date sheet. The title is the month on screen, and tapping a day is what gets saved.
 * The system dialog kept a different date in its header, so OK could confirm a day you were not looking at.
 */
export function DateCalendar({ visible, label, value, minDate, onClose, onSelect }: DateCalendarProps) {
  const colors = useTheme();
  const ripple = useRipple();
  const initial = isValidIsoDate(value) ? parseIsoDate(value) : parseIsoDate(todayIso());
  const [year, setYear] = useState(initial.getFullYear());
  const [month, setMonth] = useState(initial.getMonth());
  const [pageAnchor, setPageAnchor] = useState(initial.getFullYear());
  const [mode, setMode] = useState<Mode>('days');
  const wasOpen = useRef(false);
  const start = useMemo(() => weekStart(), []);
  const headers = useMemo(() => weekdayHeaders(start), [start]);
  const maxYear = lastCalendarYear();

  useEffect(() => {
    if (visible && !wasOpen.current) {
      const date = isValidIsoDate(value) ? parseIsoDate(value) : parseIsoDate(todayIso());
      setYear(date.getFullYear());
      setMonth(date.getMonth());
      setPageAnchor(date.getFullYear());
      setMode('days');
    }
    wasOpen.current = visible;
  }, [visible, value]);

  const cells = useMemo(() => monthCells(year, month, start), [year, month, start]);
  const years = useMemo(() => yearBlock(pageAnchor, FIRST_YEAR, maxYear), [pageAnchor, maxYear]);
  const monthName = new Date(year, month, 1).toLocaleDateString('en-AU', { month: 'long' });

  const choose = (iso: string) => {
    haptics.select();
    onSelect(iso);
  };

  const canShift = (delta: number) => {
    if (mode === 'years') {
      const edge = delta < 0 ? years[0] : years[years.length - 1];
      if (edge === undefined) return false;
      const next = edge + delta;
      return next >= FIRST_YEAR && next <= maxYear;
    }
    if (mode === 'months') return year + delta >= FIRST_YEAR && year + delta <= maxYear;
    const next = addMonths(year, month, delta);
    return next.year >= FIRST_YEAR && next.year <= maxYear;
  };

  const shift = (delta: number) => {
    if (!canShift(delta)) return;
    if (mode === 'years') {
      const edge = delta < 0 ? years[0] : years[years.length - 1];
      if (edge !== undefined) setPageAnchor(edge + delta);
      return;
    }
    if (mode === 'months') {
      setYear(year + delta);
      return;
    }
    const next = addMonths(year, month, delta);
    setYear(next.year);
    setMonth(next.monthIndex);
  };

  const firstYear = years[0] ?? year;
  const lastYear = years[years.length - 1] ?? year;
  const title = mode === 'days' ? `${monthName} ${year}` : mode === 'months' ? String(year) : `${firstYear} – ${lastYear}`;
  const openTitle = () => {
    if (mode === 'days') setMode('months');
    else if (mode === 'months') {
      setPageAnchor(year);
      setMode('years');
    } else setMode('months');
  };

  const stepBack = () => {
    if (mode === 'years') setMode('months');
    else if (mode === 'months') setMode('days');
    else onClose();
  };

  const header = (
    <View>
      <Text style={[styles.kicker, { color: colors.textMuted }]}>{label}</Text>
      <View style={styles.nav}>
        <Arrow
          label={mode === 'days' ? 'Previous month' : mode === 'months' ? 'Previous year' : 'Previous years'}
          onPress={() => shift(-1)}
          color={canShift(-1) ? colors.text : colors.textMuted}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          accessibilityHint={mode === 'days' ? 'Choose another month' : mode === 'months' ? 'Choose another year' : 'Back to months'}
          android_ripple={ripple}
          onPress={openTitle}
          style={styles.titleButton}>
          <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        </Pressable>
        <Arrow
          label={mode === 'days' ? 'Next month' : mode === 'months' ? 'Next year' : 'Next years'}
          onPress={() => shift(1)}
          color={canShift(1) ? colors.text : colors.textMuted}
        />
      </View>
      <RedRule style={styles.rule} />
    </View>
  );

  return (
    <SheetModal visible={visible} onClose={onClose} onRequestClose={stepBack} closeLabel="Close calendar" header={header}>
      <Text style={[styles.chosen, { color: colors.textSecondary }]}>
        {isValidIsoDate(value) ? `Chosen · ${formatShortDate(value)}` : 'Choose a day'}
      </Text>

      {mode === 'days' ? (
        <View>
          <View style={styles.row}>
            {headers.map((day) => (
              <Text key={day.name} accessibilityLabel={day.name} style={[styles.weekday, { color: colors.textMuted }]}>
                {day.letter}
              </Text>
            ))}
          </View>
          <View style={[styles.grid, styles.daysGrid]}>
            {cells.map((cell) => {
              // The days around the 1st and the last only keep the columns under their weekdays. They are not shown
              // and cannot be picked, so a day from the month before or after is never saved by mistake.
              if (!cell.inMonth) return <View key={cell.iso} style={styles.cell} />;
              const selected = cell.iso === value;
              const today = cell.iso === todayIso();
              const day = Number(cell.iso.slice(8));
              const tooEarly = minDate !== undefined && cell.iso < minDate;
              return (
                <Pressable
                  key={cell.iso}
                  accessibilityRole="button"
                  accessibilityLabel={formatShortDate(cell.iso)}
                  accessibilityState={{ selected, disabled: tooEarly }}
                  android_ripple={ripple}
                  disabled={tooEarly}
                  onPress={() => choose(cell.iso)}
                  style={styles.cell}>
                  <View
                    style={[
                      styles.mark,
                      selected ? { backgroundColor: colors.text } : null,
                      today && !selected ? { borderWidth: 1, borderColor: colors.text } : null,
                    ]}>
                    <Text
                      maxFontSizeMultiplier={1.4}
                      style={[
                        styles.day,
                        { color: selected ? colors.background : tooEarly ? colors.textMuted : colors.text },
                        tooEarly ? styles.dimmed : null,
                      ]}>
                      {day}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {mode === 'months' ? (
        <View style={styles.grid}>
          {MONTH_LABELS.map((name, index) => {
            const selected = index === month;
            return (
              <Pressable
                key={name}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                android_ripple={ripple}
                onPress={() => {
                  setMonth(index);
                  setMode('days');
                }}
                style={styles.choice}>
                <View style={[styles.choiceMark, selected ? { backgroundColor: colors.text } : null]}>
                  <Text style={[styles.choiceText, { color: selected ? colors.background : colors.text }]}>{name}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {mode === 'years' ? (
        <View style={styles.grid}>
          {years.map((item) => {
            const selected = item === year;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                android_ripple={ripple}
                onPress={() => {
                  setYear(item);
                  setMode('months');
                }}
                style={styles.choice}>
                <View style={[styles.choiceMark, selected ? { backgroundColor: colors.text } : null]}>
                  <Text style={[styles.choiceText, { color: selected ? colors.background : colors.text }]}>{item}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.footer}>
        <Pressable accessibilityRole="button" android_ripple={ripple} onPress={onClose} style={styles.footerButton}>
          <Text style={[styles.footerText, { color: colors.textMuted }]}>Cancel</Text>
        </Pressable>
        {minDate !== undefined && todayIso() < minDate ? null : (
          <Pressable accessibilityRole="button" android_ripple={ripple} onPress={() => choose(todayIso())} style={styles.footerButton}>
            <Text style={[styles.footerText, { color: colors.text }]}>Today</Text>
          </Pressable>
        )}
      </View>
    </SheetModal>
  );
}

function Arrow({ label, onPress, color }: { label: string; onPress: () => void; color: string }) {
  const ripple = useRipple(true);
  const isPrev = label.startsWith('Previous');
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} android_ripple={ripple} onPress={onPress} hitSlop={8} style={styles.arrow}>
      <SymbolView
        name={isPrev ? { ios: 'chevron.left', android: 'chevron_left' } : { ios: 'chevron.right', android: 'chevron_right' }}
        tintColor={color}
        size={18}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  kicker: { ...Typography.micro, marginBottom: Spacing.two },
  nav: { flexDirection: 'row', alignItems: 'center' },
  titleButton: { flex: 1, alignItems: 'center', paddingVertical: Spacing.one },
  title: { fontFamily: DISPLAY_FONT, fontSize: 18, letterSpacing: 1.4, textTransform: 'uppercase' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.two },
  chosen: { fontFamily: SERIF_FONT, fontSize: 16, marginBottom: Spacing.three },
  row: { flexDirection: 'row' },
  weekday: { ...Typography.micro, width: '14.2857%', textAlign: 'center', marginBottom: Spacing.one },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  // Room for six weeks whatever the month, so the arrows and the buttons stay where the thumb left them.
  daysGrid: { minHeight: CELL_HEIGHT * 6 },
  cell: { width: '14.2857%', height: CELL_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 16, fontVariant: ['tabular-nums'] },
  dimmed: { opacity: 0.4 },
  choice: { width: '33.333%', height: 52, alignItems: 'center', justifyContent: 'center' },
  choiceMark: { minWidth: 72, height: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  choiceText: { fontFamily: LABEL_FONT, fontSize: 14, letterSpacing: 0.6, fontVariant: ['tabular-nums'] },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.two },
  footerButton: { height: Control.chip, justifyContent: 'center', paddingHorizontal: Control.pad },
  footerText: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
