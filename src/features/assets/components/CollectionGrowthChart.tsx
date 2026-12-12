import { memo, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Typography, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { buildAreaPath, polylineLength, type ChartPoint } from '@/lib/chartPath';
import { daysBetweenIso, formatShortDate } from '@/lib/dates';
import { formatCompactMoney, formatMoney } from '@/lib/money';

import type { GrowthPoint } from '../types';

const CHART_HEIGHT = 132;
const PAD_TOP = 12;
const PAD_BOTTOM = 8;
const PAD_RIGHT = 12;
const PAD_LEFT = 28;
const DOT_RADIUS = 3.5;
const HALO_RADIUS = 8;
const STROKE_WIDTH = 2;
const DRAW_MS = 800;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** The series last drawn. A rebuilt chart for the same points shows the finished line instead of drawing again. */
let drawnSeriesKey = '';

function growthSeriesKey(points: readonly GrowthPoint[]): string {
  let key = '';
  for (const point of points) key += `${point.date}:${point.total}|`;
  return key;
}

function sameGrowth(prev: readonly GrowthPoint[], next: readonly GrowthPoint[]): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let index = 0; index < prev.length; index += 1) {
    if (prev[index].date !== next[index].date || prev[index].total !== next[index].total) return false;
  }
  return true;
}

interface CollectionGrowthChartProps {
  points: readonly GrowthPoint[];
}

/**
 * Cumulative cost by purchase date, as a step line in the accent colour. The total only changes on a purchase day.
 * A quiet fill sits under the steps. The axis keeps the dates and the zero line; the headline already shows the total.
 * The dot at the end marks today. The line draws once. Reduce Motion shows it complete.
 * Needs two distinct dates, so a brand-new collection shows nothing rather than a lone dot.
 */
function CollectionGrowthChartComponent({ points }: CollectionGrowthChartProps) {
  const colors = useTheme();
  const currency = useActiveCurrency();
  const seriesKey = useMemo(() => growthSeriesKey(points), [points]);
  const skipDraw = useRef(drawnSeriesKey !== '' && drawnSeriesKey === seriesKey);
  const [width, setWidth] = useState(0);
  const [scrubIndex, setScrubIndex] = useState<number | null>(null);

  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));

  const geometry = useMemo(() => {
    if (points.length < 2 || width === 0) return null;

    const first = points[0];
    const last = points[points.length - 1];
    const spanDays = Math.max(daysBetweenIso(first.date, last.date), 1);
    const maxTotal = Math.max(last.total, 1);
    const drawWidth = width - PAD_LEFT - PAD_RIGHT;
    const drawHeight = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
    const yFor = (total: number) => PAD_TOP + (1 - total / maxTotal) * drawHeight;

    const chartPoints: ChartPoint[] = points.map((point) => ({
      x: PAD_LEFT + (daysBetweenIso(first.date, point.date) / spanDays) * drawWidth,
      y: yFor(point.total),
    }));

    const steps: ChartPoint[] = [chartPoints[0]];
    for (let i = 1; i < chartPoints.length; i++) {
      steps.push({ x: chartPoints[i].x, y: chartPoints[i - 1].y }, chartPoints[i]);
    }
    const line = steps.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const baseline = yFor(0);

    return {
      chartPoints,
      line,
      area: buildAreaPath(line, steps, baseline),
      end: chartPoints[chartPoints.length - 1],
      dashLength: Math.ceil(polylineLength(steps)) + 2,
      grid: [0, 0.5, 1].map((level) => ({
        y: yFor(maxTotal * level),
        // The foot and the peak are named; the middle line is only a guide.
        label: level === 0 ? formatCompactMoney(0, currency) : level === 1 ? formatCompactMoney(maxTotal, currency) : null,
      })),
    };
  }, [points, width, currency]);

  const responder = useMemo(() => {
    const xs = geometry?.chartPoints.map((point) => point.x) ?? [];
    const indexAt = (x: number) => {
      let found = 0;
      for (let i = 0; i < xs.length; i++) if (xs[i] <= x) found = i;
      return found;
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onMoveShouldSetPanResponderCapture: (_event, gesture) => Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => setScrubIndex(indexAt(event.nativeEvent.locationX)),
      onPanResponderMove: (event) => setScrubIndex(indexAt(event.nativeEvent.locationX)),
      onPanResponderRelease: () => setScrubIndex(null),
      onPanResponderTerminate: () => setScrubIndex(null),
    });
  }, [geometry]);

  const dashLength = geometry?.dashLength ?? 0;
  const progress = useSharedValue(skipDraw.current ? 1 : 0);
  useEffect(() => {
    if (dashLength === 0) return;
    // Same series as the chart already on screen: keep the finished line. A new series still draws once.
    if (skipDraw.current && seriesKey === drawnSeriesKey) {
      progress.set(1);
      return;
    }
    skipDraw.current = false;
    drawnSeriesKey = seriesKey;
    progress.set(0);
    progress.set(withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }));
  }, [dashLength, seriesKey, progress]);
  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: dashLength * (1 - progress.get()),
  }));
  const fillProps = useAnimatedProps(() => ({
    fillOpacity: 0.16 * progress.get(),
  }));
  const dotProps = useAnimatedProps(() => ({
    opacity: progress.get() > 0.98 ? 1 : 0,
  }));

  const first = points[0];
  const last = points[points.length - 1];
  const summary =
    points.length >= 2
      ? `Cost basis grew to ${formatMoney(last.total, currency)} between ${formatShortDate(first.date)} and ${formatShortDate(last.date)}`
      : undefined;

  if (points.length < 2) return null;

  const active = scrubIndex !== null ? points[scrubIndex] : null;
  const activePoint = scrubIndex !== null && geometry ? geometry.chartPoints[scrubIndex] : null;
  const stroke = colors.accent;

  return (
    <View accessible accessibilityLabel={summary} style={styles.container}>
      <View onLayout={onLayout} style={styles.canvas} {...responder.panHandlers}>
        {geometry ? (
          <>
            <Svg width={width} height={CHART_HEIGHT} pointerEvents="none">
              {geometry.grid.map((gridLine) => (
                <Line
                  key={gridLine.y}
                  x1={PAD_LEFT}
                  x2={width}
                  y1={gridLine.y}
                  y2={gridLine.y}
                  stroke={colors.textMuted}
                  strokeOpacity={0.22}
                  strokeWidth={StyleSheet.hairlineWidth}
                />
              ))}
              <AnimatedPath d={geometry.area} fill={stroke} animatedProps={fillProps} />
              <AnimatedPath
                d={geometry.line}
                stroke={stroke}
                strokeWidth={STROKE_WIDTH}
                strokeLinejoin="round"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={`${dashLength} ${dashLength}`}
                animatedProps={lineProps}
              />
              {activePoint ? (
                <Line x1={activePoint.x} x2={activePoint.x} y1={0} y2={CHART_HEIGHT} stroke={stroke} strokeOpacity={0.35} strokeWidth={StyleSheet.hairlineWidth} />
              ) : null}
              {activePoint ? (
                <EndMark cx={activePoint.x} cy={activePoint.y} color={stroke} />
              ) : (
                <EndMark cx={geometry.end.x} cy={geometry.end.y} color={stroke} animatedProps={dotProps} />
              )}
            </Svg>
            {geometry.grid.map((gridLine) =>
              gridLine.label ? (
                <Text
                  key={`l${gridLine.label}${gridLine.y}`}
                  pointerEvents="none"
                  style={[styles.gridLabel, { top: Math.max(gridLine.y - 13, 0), color: colors.textMuted }]}>
                  {gridLine.label}
                </Text>
              ) : null
            )}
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

export const CollectionGrowthChart = memo(CollectionGrowthChartComponent, (prev, next) => sameGrowth(prev.points, next.points));

function EndMark({
  cx,
  cy,
  color,
  animatedProps,
}: {
  cx: number;
  cy: number;
  color: string;
  animatedProps?: ComponentProps<typeof AnimatedCircle>['animatedProps'];
}) {
  if (animatedProps) {
    return (
      <>
        <AnimatedCircle cx={cx} cy={cy} r={HALO_RADIUS} fill={color} fillOpacity={0.28} animatedProps={animatedProps} />
        <AnimatedCircle cx={cx} cy={cy} r={DOT_RADIUS} fill={color} animatedProps={animatedProps} />
      </>
    );
  }
  return (
    <>
      <Circle cx={cx} cy={cy} r={HALO_RADIUS} fill={color} fillOpacity={0.28} />
      <Circle cx={cx} cy={cy} r={DOT_RADIUS} fill={color} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { gap: Spacing.two },
  canvas: { height: CHART_HEIGHT },
  gridLabel: { position: 'absolute', left: 0, ...Typography.tabular, fontSize: 11, letterSpacing: 0.2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingLeft: PAD_LEFT },
  axisLabel: { ...Typography.tabular, fontSize: 11, letterSpacing: 0.2 },
  readout: { ...Typography.tabular, fontSize: 14 },
});
