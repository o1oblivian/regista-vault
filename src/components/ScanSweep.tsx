import { useEffect, useId } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '@/core/theme';

import { BAND_FRACTION, CONTINUOUS, SWEEP_MS, sweepRunMs, sweepTravel } from './scanSweepMath';

interface ScanSweepProps {
  /** Runs while true. Leave false to render nothing. */
  active?: boolean;
  /** One-way sweeps before it fades out, or `CONTINUOUS` (the default) to keep going while `active`. */
  passes?: number;
  /** Changing this restarts the sweep, e.g. a new photo's uri. */
  trigger?: string | number;
  /** Beam colour. Defaults to the accent. */
  color?: string;
  /** Beam height as a share of the frame. A live scanner uses a thinner beam than a photo. */
  bandFraction?: number;
}

const FADE_MS = 220;

/**
 * A soft beam that glides over the frame it is placed in, like a scanner reading a page. The parent decides the
 * size and should clip it (`overflow: 'hidden'`). It never takes a touch, runs on the UI thread, and is skipped
 * entirely when the phone is set to reduce motion.
 */
export function ScanSweep({
  active = true,
  passes = CONTINUOUS,
  trigger,
  color,
  bandFraction = BAND_FRACTION,
}: ScanSweepProps) {
  const colors = useTheme();
  const beam = color ?? colors.accent;
  const gradientId = `scanSweep${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const reduceMotion = useReducedMotion();
  const frameHeight = useSharedValue(0);
  const band = useSharedValue(bandFraction);
  const progress = useSharedValue(0);
  const opacity = useSharedValue(0);

  useEffect(() => {
    band.set(bandFraction);
  }, [band, bandFraction]);

  useEffect(() => {
    cancelAnimation(progress);
    cancelAnimation(opacity);
    if (!active || reduceMotion) {
      opacity.set(withTiming(0, { duration: FADE_MS }));
      return;
    }
    progress.set(0);
    // Reversing makes each repeat glide back the way it came instead of jumping to the top.
    progress.set(withRepeat(withTiming(1, { duration: SWEEP_MS, easing: Easing.inOut(Easing.cubic) }), passes, true));
    const runMs = sweepRunMs(passes);
    opacity.set(
      runMs === null
        ? withTiming(1, { duration: FADE_MS })
        : withSequence(
            withTiming(1, { duration: FADE_MS }),
            withDelay(Math.max(runMs - FADE_MS * 2, 0), withTiming(0, { duration: FADE_MS }))
          )
    );
    return () => {
      cancelAnimation(progress);
      cancelAnimation(opacity);
    };
  }, [active, passes, trigger, reduceMotion, progress, opacity]);

  const bandStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: progress.get() * sweepTravel(frameHeight.get(), band.get()) }],
  }));

  const onLayout = (event: LayoutChangeEvent) => frameHeight.set(event.nativeEvent.layout.height);

  return (
    <Animated.View pointerEvents="none" style={StyleSheet.absoluteFill} onLayout={onLayout}>
      <Animated.View style={[styles.band, { height: `${bandFraction * 100}%` }, bandStyle]}>
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={beam} stopOpacity={0} />
              <Stop offset="0.42" stopColor={beam} stopOpacity={0.22} />
              <Stop offset="0.5" stopColor={beam} stopOpacity={0.95} />
              <Stop offset="0.58" stopColor={beam} stopOpacity={0.22} />
              <Stop offset="1" stopColor={beam} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gradientId})`} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', top: 0, left: 0, right: 0 },
});
