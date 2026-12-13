import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { SIGNAL_RED } from '@/core/theme';
import { haptics } from '@/lib/haptics';

import { PRICE_TAG, TAG_HEIGHT, TAG_WIDTH } from './collectionArt';

/** A beat after the spring starts, when the tag has fallen far enough to feel like it has landed. */
const LANDING_MS = 160;
const SPRING = { damping: 10, stiffness: 170, mass: 0.8, reduceMotion: ReduceMotion.System } as const;

interface PriceTagProps {
  /** Where the tag's string meets the piece, in plate units. */
  x: number;
  y: number;
  /** Screen pixels per plate unit. */
  scale: number;
  /** How far the settled tag leans, in degrees. */
  tilt: number;
  delayMs: number;
  /** The page is showing, so the tag should fall into place. When it is not, the tag waits out of sight. */
  active: boolean;
  reduceMotion: boolean;
}

/** A price tag in signal red that drops onto its piece, swings once on its string, and gives a small tick. */
export function PriceTag({ x, y, scale, tilt, delayMs, active, reduceMotion }: PriceTagProps) {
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
    drop.set(withDelay(delayMs, withSpring(1, SPRING)));
    const tick = setTimeout(haptics.select, delayMs + LANDING_MS);
    return () => clearTimeout(tick);
  }, [active, reduceMotion, delayMs, drop]);

  const style = useAnimatedStyle(() => {
    const fall = 1 - drop.get();
    return {
      opacity: Math.min(drop.get() * 4, 1),
      transform: [{ translateY: -fall * 30 * scale }, { rotate: `${tilt - fall * 14}deg` }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.tag,
        { left: (x - TAG_WIDTH / 2) * scale, top: (y - TAG_HEIGHT) * scale, width: TAG_WIDTH * scale, height: TAG_HEIGHT * scale },
        style,
      ]}>
      <Svg width={TAG_WIDTH * scale} height={TAG_HEIGHT * scale} viewBox={`0 0 ${TAG_WIDTH} ${TAG_HEIGHT}`}>
        <Path d={PRICE_TAG.d} fill="none" stroke={SIGNAL_RED} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // The tag swings from the point where its string meets the piece, the bottom middle of its box.
  tag: { position: 'absolute', transformOrigin: '50% 100%' },
});
