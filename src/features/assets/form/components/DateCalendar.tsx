import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { RedRule } from '@/components/RedRule';
import { DISPLAY_FONT, LABEL_FONT, SERIF_FONT, Spacing, Typography, useTheme } from '@/core/theme';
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

interface DateCalendarProps {
  visible: boolean;
  label: string;
  /** ISO `YYYY-MM-DD`, or empty when nothing is chosen yet. */
  value: string;
  onClose: () => void;
  onSelect: (isoDate: string) => void;
}

/**
 * The date sheet. The title is the month on screen, and tapping a day is what gets saved.
 * The system dialog kept a different date in its header, so OK could confirm a day you were not looking at.
 */
export function DateCalendar({ visible, label, value, onClose, onSelect }: DateCalendarProps) {
  const colors = useTheme();
  const insets = useSafeAreaInsets();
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

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={stepBack} statusBarTranslucent>
      <View style={styles.root}>
        <Pressable accessibilityLabel="Close calendar" style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.backgroundSheet, paddingBottom: Math.max(insets.bottom, Spacing.three) }]}>
          <Text style={[styles.kicker, { color: colors.textMuted }]}>{label}</Text>
          <View style={styles.nav}>
            <Arrow label={mode === 'days' ? 'Previous month' : mode === 'months' ? 'Previous year' : 'Previous years'} onPress={() => shift(-1)} color={canShift(-1) ? colors.text : colors.textMuted} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={title}
              accessibilityHint={mode === 'days' ? 'Choose another month' : mode === 'months' ? 'Choose another year' : 'Back to months'}
              onPress={openTitle}
              style={styles.titleButton}>
              <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
            </Pressable>
            <Arrow label={mode === 'days' ? 'Next month' : mode === 'months' ? 'Next year' : 'Next years'} onPress={() => shift(1)} color={canShift(1) ? colors.text : colors.textMuted} />
          </View>
          <RedRule style={styles.rule} />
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
              <View style={styles.grid}>
                {cells.map((cell) => {
                  const selected = cell.iso === value;
                  const today = cell.iso === todayIso();
                  const day = Number(cell.iso.slice(8));
                  return (
                    <Pressable
                      key={cell.iso}
                      accessibilityRole="button"
                      accessibilityLabel={formatShortDate(cell.iso)}
                      accessibilityState={{ selected }}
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
                            { color: selected ? colors.background : cell.inMonth ? colors.text : colors.textMuted },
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
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.footerButton}>
              <Text style={[styles.footerText, { color: colors.textMuted }]}>Cancel</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => choose(todayIso())} style={styles.footerButton}>
              <Text style={[styles.footerText, { color: colors.text }]}>Today</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function Arrow({ label, onPress, color }: { label: string; onPress: () => void; color: string }) {
  const glyph = label.startsWith('Previous') ? '‹' : '›';
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.arrow}>
      <Text style={[styles.arrowGlyph, { color }]}>{glyph}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  sheet: { padding: Spacing.three },
  kicker: { ...Typography.micro, marginBottom: Spacing.two },
  nav: { flexDirection: 'row', alignItems: 'center' },
  titleButton: { flex: 1, alignItems: 'center', paddingVertical: Spacing.one },
  title: { fontFamily: DISPLAY_FONT, fontSize: 18, letterSpacing: 1.4, textTransform: 'uppercase' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  arrowGlyph: { fontFamily: DISPLAY_FONT, fontSize: 28, lineHeight: 32 },
  rule: { marginTop: Spacing.two, marginBottom: Spacing.two },
  chosen: { fontFamily: SERIF_FONT, fontSize: 16, marginBottom: Spacing.three },
  row: { flexDirection: 'row' },
  weekday: { ...Typography.micro, width: '14.2857%', textAlign: 'center', marginBottom: Spacing.one },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.2857%', height: 44, alignItems: 'center', justifyContent: 'center' },
  mark: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 16, fontVariant: ['tabular-nums'] },
  choice: { width: '33.333%', height: 52, alignItems: 'center', justifyContent: 'center' },
  choiceMark: { minWidth: 72, height: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two },
  choiceText: { fontFamily: LABEL_FONT, fontSize: 14, letterSpacing: 0.6, fontVariant: ['tabular-nums'] },
  footer: { flexDirection: 'row', justifyContent: 'space-between', marginTop: Spacing.two },
  footerButton: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.one },
  footerText: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
