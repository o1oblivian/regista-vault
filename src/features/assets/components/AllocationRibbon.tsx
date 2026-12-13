import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useRipple, withAlpha } from '@/components/useRipple';
import { HEADING_FONT, Spacing, Typography, useTheme, type ThemePalette } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { CATEGORY_SHORT_LABELS } from '@/domain/assets/categories';
import { haptics } from '@/lib/haptics';
import { formatMoney } from '@/lib/money';
import type { AssetCategory } from '@/types/asset';

import { ribbonLayout, segmentAt, type RibbonKey, type RibbonSegment } from '../logic/allocationRibbon';

const ZONE_HEIGHT = 44;
const BAR_HEIGHT = 14;
const GAP = 2;
const MIN_SEGMENT = 6;
const LEGEND_ROWS = 3;
const REVEAL_MS = 650;
/** Opacity of the first named segments after the accent one, so neighbours stay apart on black. */
const STEPS = [0.66, 0.46, 0.32, 0.2] as const;
const DIMMED = 0.3;

/** The segments last drawn. A rebuilt ribbon for the same split shows the finished bar instead of growing again. */
let drawnRibbonKey = '';

function ribbonKey(segments: readonly RibbonSegment[]): string {
  return segments.map((segment) => `${segment.key}:${segment.value}`).join('|');
}

/** The name on a segment, in the short form that fits a legend row. */
export function ribbonTitle(segment: RibbonSegment): string {
  return segment.key === 'other' ? 'Other' : CATEGORY_SHORT_LABELS[segment.key];
}

/** The fill that tells one segment from the next: the accent first, then lighter steps, and an outline for Other. */
function swatchStyle(segment: RibbonSegment, index: number, colors: ThemePalette) {
  if (segment.key === 'other') return { borderWidth: 1, borderColor: colors.textMuted } as const;
  if (index === 0) return { backgroundColor: colors.accent } as const;
  return { backgroundColor: withAlpha(colors.text, STEPS[Math.min(index - 1, STEPS.length - 1)]) } as const;
}

interface AllocationRibbonProps {
  segments: readonly RibbonSegment[];
  /** The segment being scrubbed, or null at rest. The parent turns it into the headline. */
  focusedKey: RibbonKey | null;
  onFocusChange: (key: RibbonKey | null) => void;
  /** A tap on the bar or a legend row. A category opens its holdings; null opens them all. */
  onOpen: (category: AssetCategory | null) => void;
}

/**
 * Where the cost basis sits, as one square-ended bar split by category with a short legend below it.
 * Dragging across the bar peeks at each category (the headline above changes with it) and lifting the finger puts
 * the total back. A tap opens the holdings. The bar grows in once; Reduce Motion shows it complete.
 */
function AllocationRibbonComponent({ segments, focusedKey, onFocusChange, onOpen }: AllocationRibbonProps) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const key = useMemo(() => ribbonKey(segments), [segments]);
  const [width, setWidth] = useState(0);
  const pressX = useRef(0);

  const spans = useMemo(() => ribbonLayout(segments.map((segment) => segment.share), width, GAP, MIN_SEGMENT), [segments, width]);

  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));

  const responder = useMemo(() => {
    // Setting the focus it already has does nothing, and the haptic below fires only when it changes.
    const focusAt = (x: number) => {
      const index = segmentAt(spans, x);
      if (index >= 0) onFocusChange(segments[index].key);
    };
    const clear = () => onFocusChange(null);
    const horizontal = (_event: GestureResponderEvent, gesture: { dx: number; dy: number }) =>
      Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5;
    return PanResponder.create({
      onMoveShouldSetPanResponder: horizontal,
      onMoveShouldSetPanResponderCapture: horizontal,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => focusAt(event.nativeEvent.locationX),
      onPanResponderMove: (event) => focusAt(event.nativeEvent.locationX),
      onPanResponderRelease: clear,
      onPanResponderTerminate: clear,
    });
  }, [spans, segments, onFocusChange]);

  useEffect(() => {
    if (focusedKey !== null) haptics.select();
  }, [focusedKey]);

  const progress = useSharedValue(drawnRibbonKey === key ? 1 : 0);
  useEffect(() => {
    // Same split as the bar already on screen: keep it finished. A new split grows once.
    if (key === drawnRibbonKey) {
      progress.set(1);
      return;
    }
    drawnRibbonKey = key;
    progress.set(0);
    progress.set(withTiming(1, { duration: REVEAL_MS, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }));
  }, [key, progress]);
  const revealStyle = useAnimatedStyle(() => ({ width: width * progress.get() }));

  if (segments.length === 0) return null;

  const legend = segments.slice(0, LEGEND_ROWS);
  const categoryCount = segments.reduce((sum, segment) => sum + segment.members.length, 0);
  const shownCategories = legend.reduce((sum, segment) => sum + segment.members.length, 0);
  const hidden = categoryCount - shownCategories;

  const openSegment = (segment: RibbonSegment) => onOpen(segment.key === 'other' ? null : segment.key);

  return (
    // box-none: the gaps between the bar and the rows let a tap through to whatever sits behind the ribbon.
    <View pointerEvents="box-none" style={styles.container}>
      <View onLayout={onLayout} style={styles.zone} {...responder.panHandlers}>
        <Animated.View pointerEvents="none" style={[styles.reveal, revealStyle]}>
          <View style={[styles.bar, { width }]}>
            {segments.map((segment, index) => {
              const span = spans[index];
              if (!span) return null;
              return (
                <View
                  key={segment.key}
                  style={[
                    styles.segment,
                    swatchStyle(segment, index, colors),
                    { left: span.x, width: span.width, opacity: focusedKey === null || focusedKey === segment.key ? 1 : DIMMED },
                  ]}
                />
              );
            })}
          </View>
        </Animated.View>
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          // Where the finger landed comes from the press-in event: on the web the press event is a click, which has no locationX.
          onPressIn={(event) => {
            pressX.current = event.nativeEvent.locationX;
          }}
          onPress={() => {
            const index = segmentAt(spans, pressX.current);
            if (index >= 0) {
              haptics.tap();
              openSegment(segments[index]);
            }
          }}
        />
      </View>

      <View pointerEvents="box-none" style={styles.legend}>
        {legend.map((segment, index) => (
          <LegendRow
            key={segment.key}
            segment={segment}
            index={index}
            currency={currency}
            dimmed={focusedKey !== null && focusedKey !== segment.key}
            onPress={() => openSegment(segment)}
          />
        ))}
        {hidden > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${hidden} more ${hidden === 1 ? 'category' : 'categories'}. Show every holding.`}
            hitSlop={{ top: 8, bottom: 8 }}
            onPress={() => onOpen(null)}
            style={styles.more}>
            <Text style={[styles.moreText, { color: colors.textMuted }]}>{`+${hidden} more`}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export const AllocationRibbon = memo(AllocationRibbonComponent);

function LegendRow({
  segment,
  index,
  currency,
  dimmed,
  onPress,
}: {
  segment: RibbonSegment;
  index: number;
  currency: string;
  dimmed: boolean;
  onPress: () => void;
}) {
  const colors = useTheme();
  const ripple = useRipple();
  const title = ribbonTitle(segment);
  const amount = formatMoney(segment.value, currency);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${segment.count} ${segment.count === 1 ? 'item' : 'items'}, ${segment.percent} percent, ${amount}. Show these items.`}
      android_ripple={ripple}
      hitSlop={{ top: 5, bottom: 5 }}
      onPress={onPress}
      style={({ pressed }) => [styles.row, { opacity: dimmed ? DIMMED + 0.1 : pressed ? 0.7 : 1 }]}>
      <View style={[styles.swatch, swatchStyle(segment, index, colors)]} />
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[styles.percent, { color: colors.textSecondary }]}>{`${segment.percent}%`}</Text>
      <Text style={[styles.amount, { color: colors.text }]} numberOfLines={1}>
        {amount}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.one },
  zone: { height: ZONE_HEIGHT, justifyContent: 'center' },
  reveal: { height: BAR_HEIGHT, overflow: 'hidden' },
  bar: { height: BAR_HEIGHT },
  segment: { position: 'absolute', top: 0, height: BAR_HEIGHT },
  legend: { gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, minHeight: 34 },
  swatch: { width: 9, height: 9 },
  name: { flex: 1, fontFamily: HEADING_FONT, fontSize: 14, lineHeight: 20 },
  percent: { ...Typography.tabular, fontSize: 13, minWidth: 38, textAlign: 'right' },
  amount: { ...Typography.tabular, fontFamily: HEADING_FONT, fontSize: 14, minWidth: 74, textAlign: 'right' },
  more: { minHeight: 28, justifyContent: 'center', paddingLeft: 9 + Spacing.two + 2 },
  moreText: { ...Typography.micro },
});
