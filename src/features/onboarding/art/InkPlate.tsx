import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg from 'react-native-svg';

import { LABEL_FONT, SIGNAL_RED } from '@/core/theme';
import { haptics } from '@/lib/haptics';

import { PLATE_DRAW_MS, PLATE_HEIGHT, PLATE_WIDTH } from './collectionArt';
import { DrawnPath } from './DrawnPath';
import type { FeaturePlate, PlateStamp } from './receiptPlate';

interface InkPlateProps {
  plate: FeaturePlate;
  /** The plate's width in pixels. Its height follows the shared plate box. */
  width: number;
  /** The slide is showing. The plate draws itself on when this turns true. */
  active: boolean;
  /** The ink. */
  color: string;
}

/**
 * A plate that draws on, then stamps its words. Decorative, so hidden from screen readers: the slide's words carry
 * the meaning. Under Reduce Motion it shows the finished drawing straight away.
 */
export function InkPlate({ plate, width, active, color }: InkPlateProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);
  const scale = width / PLATE_WIDTH;
  const height = PLATE_HEIGHT * scale;

  useEffect(() => {
    if (reduceMotion) {
      progress.set(1);
      return;
    }
    if (!active) {
      progress.set(0);
      return;
    }
    progress.set(withTiming(1, { duration: PLATE_DRAW_MS, easing: Easing.linear, reduceMotion: ReduceMotion.System }));
    const last = plate.stamps[plate.stamps.length - 1];
    const tick = setTimeout(haptics.select, last ? last.delayMs + 160 : PLATE_DRAW_MS);
    return () => clearTimeout(tick);
  }, [active, reduceMotion, progress, plate.stamps]);

  return (
    <Animated.View style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox={`0 0 ${PLATE_WIDTH} ${PLATE_HEIGHT}`}>
        {plate.marks.map((mark, index) => (
          <DrawnPath
            key={index}
            stroke={mark.stroke}
            progress={progress}
            window={mark.window}
            color={mark.red ? SIGNAL_RED : color}
            width={mark.width}
          />
        ))}
      </Svg>
      {plate.stamps.map((stamp) => (
        <Stamp key={stamp.word} stamp={stamp} scale={scale} active={active} reduceMotion={Boolean(reduceMotion)} ink={color} />
      ))}
    </Animated.View>
  );
}

function Stamp({
  stamp,
  scale,
  active,
  reduceMotion,
  ink,
}: {
  stamp: PlateStamp;
  scale: number;
  active: boolean;
  reduceMotion: boolean;
  ink: string;
}) {
  const drop = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) {
      drop.set(1);
      return;
    }
    if (!active) {
      drop.set(0);
      return;
    }
    drop.set(withDelay(stamp.delayMs, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })));
  }, [active, reduceMotion, stamp.delayMs, drop]);

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(drop.get() * 2.4, 1),
    transform: [{ translateY: (1 - drop.get()) * -10 * scale }],
  }));

  return (
    <Animated.Text
      style={[
        styles.stamp,
        {
          left: stamp.x * scale,
          top: stamp.y * scale,
          color: stamp.red ? SIGNAL_RED : ink,
          fontSize: Math.max(10, 12 * scale),
        },
        style,
      ]}>
      {stamp.word}
    </Animated.Text>
  );
}

const styles = StyleSheet.create({
  stamp: { position: 'absolute', fontFamily: LABEL_FONT, letterSpacing: 1.2, textTransform: 'uppercase' },
});
