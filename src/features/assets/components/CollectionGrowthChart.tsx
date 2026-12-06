import { useEffect, useMemo, useState } from 'react';
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { Typography, Spacing, useTheme } from '@/core/theme';
import { useActiveCurrency } from '@/db/hooks';
import { polylineLength, type ChartPoint } from '@/lib/chartPath';
import { daysBetweenIso, formatShortDate } from '@/lib/dates';
import { formatCompactMoney, formatMoney } from '@/lib/money';

import type { GrowthPoint } from '../types';

const CHART_HEIGHT = 132;
const PAD_TOP = 12;
const PAD_BOTTOM = 8;
const PAD_RIGHT = 4;
const PAD_LEFT = 44;
const DOT_RADIUS = 2.5;
const DRAW_MS = 800;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface CollectionGrowthChartProps {
  points: readonly GrowthPoint[];
}

/**
 * Cumulative cost by purchase date, as a step line: the total only changes on the day something is bought.
 * A hairline step, three quiet gridlines, and a scrub that reads the date and the total.
 * The line draws from left to right once. Reduce Motion shows it complete.
 * Needs two distinct dates, so a brand-new collection shows nothing rather than a lone dot.
 */
export function CollectionGrowthChart({ points }: CollectionGrowthChartProps) {
  const colors = useTheme();
  const currency = useActiveCurrency();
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

    return {
      chartPoints,
      line,
      end: chartPoints[chartPoints.length - 1],
      dashLength: Math.ceil(polylineLength(steps)) + 2,
      grid: [0, 0.5, 1].map((level) => ({ y: yFor(maxTotal * level), label: formatCompactMoney(maxTotal * level, currency) })),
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
  const progress = useSharedValue(0);
  useEffect(() => {
    if (dashLength === 0) return;
    progress.set(0);
    progress.set(withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System }));
  }, [dashLength, progress]);
  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: dashLength * (1 - progress.get()),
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
  const stroke = colors.text;

  return (
    <View accessible accessibilityLabel={summary} style={styles.container}>
      <View onLayout={onLayout} style={styles.canvas} {...responder.panHandlers}>
        {geometry ? (
          <>
            <Svg width={width} height={CHART_HEIGHT} pointerEvents="none">
              {geometry.grid.map((gridLine) => (
                <Line
                  key={gridLine.label + gridLine.y}
                  x1={PAD_LEFT}
                  x2={width}
                  y1={gridLine.y}
                  y2={gridLine.y}
                  stroke={colors.textMuted}
                  strokeOpacity={0.28}
                  strokeWidth={StyleSheet.hairlineWidth}
                />
              ))}
              <AnimatedPath
                d={geometry.line}
                stroke={stroke}
                strokeOpacity={0.92}
                strokeWidth={1.25}
                fill="none"
                strokeDasharray={`${dashLength} ${dashLength}`}
                animatedProps={lineProps}
              />
              {activePoint ? (
                <Line x1={activePoint.x} x2={activePoint.x} y1={0} y2={CHART_HEIGHT} stroke={stroke} strokeOpacity={0.35} strokeWidth={StyleSheet.hairlineWidth} />
              ) : null}
              {activePoint ? (
                <Circle cx={activePoint.x} cy={activePoint.y} r={DOT_RADIUS} fill={stroke} />
              ) : (
                <AnimatedCircle cx={geometry.end.x} cy={geometry.end.y} r={DOT_RADIUS} fill={stroke} animatedProps={dotProps} />
              )}
            </Svg>
            {geometry.grid.map((gridLine) => (
              <Text
                key={`l${gridLine.label}${gridLine.y}`}
                pointerEvents="none"
                style={[styles.gridLabel, { top: Math.max(gridLine.y - 13, 0), color: colors.textMuted }]}>
                {gridLine.label}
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
  container: { gap: Spacing.two },
  canvas: { height: CHART_HEIGHT },
  gridLabel: { position: 'absolute', left: 0, ...Typography.tabular, fontSize: 10, letterSpacing: 0.2 },
  axis: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingLeft: PAD_LEFT },
  axisLabel: { ...Typography.tabular, fontSize: 10, letterSpacing: 0.2 },
  readout: { ...Typography.tabular, fontSize: 14 },
});
