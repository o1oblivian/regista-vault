import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { Typography, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { daysBetweenIso, formatShortDate } from '@/lib/dates';
import { polylineLength, type ChartPoint } from '@/lib/chartPath';
import { formatMoney } from '@/lib/money';

import type { GrowthPoint } from '../types';

const CHART_HEIGHT = 150;
const PAD_TOP = 16;
const PAD_BOTTOM = 4;
const PAD_RIGHT = 6;
const DOT_RADIUS = 4.5;
const DRAW_MS = 1100;
const GRID_LEVELS = [0, 0.5, 1];

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface CollectionGrowthChartProps {
  points: readonly GrowthPoint[];
}

/** "$296k" for the gridline labels: short enough to sit on the line without crowding the curve. */
function compactMoney(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000)}k`;
  return `$${Math.round(value)}`;
}

/**
 * Cumulative spend by purchase date, drawn as a step line: the total only changes on the day something
 * is bought, so steps are the honest shape. Three labelled gridlines give the scale, the line draws itself
 * in once, and dragging a finger across it reads off the date and the total at that moment.
 * Needs two distinct dates to draw, so a brand-new collection shows nothing rather than a lone dot.
 */
export function CollectionGrowthChart({ points }: CollectionGrowthChartProps) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const gradientId = useId();
  const [width, setWidth] = useState(0);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);
  const progress = useSharedValue(0);

  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));

  const geometry = useMemo(() => {
    if (points.length < 2 || width === 0) return null;

    const first = points[0];
    const last = points[points.length - 1];
    const spanDays = Math.max(daysBetweenIso(first.date, last.date), 1);
    const maxTotal = Math.max(last.total, 1);
    const drawWidth = width - PAD_RIGHT;
    const drawHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const yFor = (total: number) => PAD_TOP + (1 - total / maxTotal) * drawHeight;

    const chartPoints: ChartPoint[] = points.map((point) => ({
      x: (daysBetweenIso(first.date, point.date) / spanDays) * drawWidth,
      y: yFor(point.total),
    }));

    // A step: hold the previous total until the day of the next purchase, then jump.
    const steps: ChartPoint[] = [chartPoints[0]];
    for (let i = 1; i < chartPoints.length; i++) {
      steps.push({ x: chartPoints[i].x, y: chartPoints[i - 1].y }, chartPoints[i]);
    }
    const line = steps.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const base = CHART_HEIGHT;

    return {
      chartPoints,
      line,
      area: `${line} L${steps[steps.length - 1].x.toFixed(1)} ${base} L${steps[0].x.toFixed(1)} ${base} Z`,
      end: chartPoints[chartPoints.length - 1],
      dashLength: Math.ceil(polylineLength(steps)) + 2,
      grid: GRID_LEVELS.map((level) => ({ y: yFor(maxTotal * level), label: compactMoney(maxTotal * level) })),
      drawWidth,
    };
  }, [points, width]);

  const dashLength = geometry?.dashLength ?? 0;

  useEffect(() => {
    if (dashLength === 0) return;
    progress.set(0);
    progress.set(
      withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })
    );
  }, [dashLength, progress]);

  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: dashLength * (1 - progress.get()),
  }));
  const areaProps = useAnimatedProps(() => ({ opacity: progress.get() }));
  const dotProps = useAnimatedProps(() => ({ opacity: progress.get() > 0.95 ? 1 : 0 }));

  // Dragging reads the latest layout through a ref, so the responder is created once.
  const scrub = useRef({ xs: [] as number[], startX: 0 });
  scrub.current.xs = geometry?.chartPoints.map((p) => p.x) ?? [];

  const indexAt = (x: number) => {
    const xs = scrub.current.xs;
    let found = 0;
    for (let i = 0; i < xs.length; i++) if (xs[i] <= x) found = i;
    return found;
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Only a mostly-horizontal drag scrubs, so a tap still opens the screen and vertical scrolling works.
        onMoveShouldSetPanResponder: (_event, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onMoveShouldSetPanResponderCapture: (_event, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event, g) => {
          scrub.current.startX = event.nativeEvent.locationX - g.dx;
          setScrubIndex(indexAt(event.nativeEvent.locationX));
        },
        onPanResponderMove: (_event, g) => setScrubIndex(indexAt(scrub.current.startX + g.dx)),
        onPanResponderRelease: () => setScrubIndex(null),
        onPanResponderTerminate: () => setScrubIndex(null),
      }),
    []
  );

  const first = points[0];
  const last = points[points.length - 1];
  const summary =
    points.length >= 2
      ? `Collection cost grew to ${formatMoney(last.total, currency)} between ${formatShortDate(first.date)} and ${formatShortDate(last.date)}`
      : undefined;

  if (points.length < 2) return null;

  const active = scrubIndex !== null ? points[scrubIndex] : null;
  const activePoint = scrubIndex !== null && geometry ? geometry.chartPoints[scrubIndex] : null;

  return (
    <View accessible accessibilityLabel={summary} style={styles.container}>
      <View onLayout={onLayout} style={styles.canvas} {...responder.panHandlers}>
        {geometry ? (
          <>
            <Svg width={width} height={CHART_HEIGHT} pointerEvents="none">
              <Defs>
                <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.accent} stopOpacity={0.32} />
                  <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {geometry.grid.map((g) => (
                <Line
                  key={g.label + g.y}
                  x1={0}
                  x2={width}
                  y1={g.y}
                  y2={g.y}
                  stroke={colors.textMuted}
                  strokeOpacity={0.35}
                  strokeWidth={StyleSheet.hairlineWidth}
                  strokeDasharray="2 4"
                />
              ))}
              <AnimatedPath d={geometry.area} fill={`url(#${gradientId})`} animatedProps={areaProps} />
              <AnimatedPath
                d={geometry.line}
                stroke={colors.accent}
                strokeWidth={2}
                strokeLinecap="square"
                strokeLinejoin="miter"
                strokeDasharray={`${dashLength} ${dashLength}`}
                fill="none"
                animatedProps={lineProps}
              />
              {activePoint ? (
                <Line
                  x1={activePoint.x}
                  x2={activePoint.x}
                  y1={0}
                  y2={CHART_HEIGHT}
                  stroke={colors.text}
                  strokeOpacity={0.6}
                  strokeWidth={1}
                />
              ) : null}
              {activePoint ? (
                <Circle cx={activePoint.x} cy={activePoint.y} r={DOT_RADIUS} fill={colors.text} stroke={colors.accent} strokeWidth={2} />
              ) : (
                <>
                  <AnimatedCircle
                    cx={geometry.end.x}
                    cy={geometry.end.y}
                    r={DOT_RADIUS + 4}
                    fill={colors.accent}
                    fillOpacity={0.25}
                    animatedProps={dotProps}
                  />
                  <AnimatedCircle
                    cx={geometry.end.x}
                    cy={geometry.end.y}
                    r={DOT_RADIUS}
                    fill={colors.accent}
                    stroke={colors.backgroundElement}
                    strokeWidth={2}
                    animatedProps={dotProps}
                  />
                </>
              )}
            </Svg>
            {geometry.grid.map((g) => (
              <Text
                key={`l${g.label}${g.y}`}
                pointerEvents="none"
                style={[styles.gridLabel, { top: Math.max(g.y - 13, 0), color: colors.textMuted }]}>
                {g.label}
              </Text>
            ))}
          </>
        ) : null}
      </View>
      <View style={styles.axis}>
        {active ? (
          <>
            <Text style={[styles.axisLabel, { color: colors.textSecondary }]}>{formatShortDate(active.date)}</Text>
            <Text style={[styles.readout, { color: colors.text }]}>{formatMoney(active.total, currency)}</Text>
          </>
        ) : (
          <>
            <Text style={[styles.axisLabel, { color: colors.textMuted }]}>{formatShortDate(first.date)}</Text>
            <Text style={[styles.axisLabel, { color: colors.textMuted }]}>{formatShortDate(last.date)}</Text>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  canvas: { height: CHART_HEIGHT },
  gridLabel: { position: 'absolute', left: 0, ...Typography.tabular, fontSize: 9, fontWeight: '600', letterSpacing: 0.4 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  axisLabel: { ...Typography.tabular, fontSize: 10, fontWeight: '500', letterSpacing: 0.4 },
  readout: { ...Typography.tabular, fontSize: 14, fontWeight: '700' },
});
