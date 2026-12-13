import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg from 'react-native-svg';

import { LABEL_FONT, SIGNAL_RED } from '@/core/theme';

import { COLLECTION_PLATE as plate, PLATE_DRAW_MS, PLATE_HEIGHT, PLATE_WIDTH } from './collectionArt';
import { DrawnPath } from './DrawnPath';
import { PriceTag } from './PriceTag';

interface CollectionPlateProps {
  /** The plate's width in pixels. Its height follows. */
  width: number;
  /** The slide is showing. The plate draws itself on when this turns true and clears when it turns false. */
  active: boolean;
  /** The ink. */
  color: string;
  /** The small "PLATE I" label. */
  labelColor: string;
}

/**
 * Plate I of the introduction: a curio shelf drawn on stroke by stroke, then a price tag dropping onto each piece
 * and a sum drawn under them. Decorative, so hidden from screen readers: the slide's words carry the meaning.
 * Under Reduce Motion it shows the finished drawing straight away.
 */
export function CollectionPlate({ width, active, color, labelColor }: CollectionPlateProps) {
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
  }, [active, reduceMotion, progress]);

  const labelStyle = useAnimatedStyle(() => ({
    opacity: Math.min(Math.max((progress.get() - plate.labelWindow.from) / (plate.labelWindow.to - plate.labelWindow.from), 0), 1),
  }));

  return (
    <View style={{ width, height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={width} height={height} viewBox={`0 0 ${PLATE_WIDTH} ${PLATE_HEIGHT}`}>
        <DrawnPath stroke={plate.frame} progress={progress} window={plate.frameWindow} color={color} width={1.5} />
        <DrawnPath stroke={plate.frameInner} progress={progress} window={plate.frameInnerWindow} color={color} width={0.7} opacity={0.55} />
        <DrawnPath stroke={plate.shelf} progress={progress} window={plate.shelfWindow} color={color} width={1.3} />
        <DrawnPath stroke={plate.shelfShadow} progress={progress} window={plate.shelfShadowWindow} color={color} width={0.6} opacity={0.5} />
        {plate.pieces.map((piece) => (
          <DrawnPath key={`${piece.id}-outline`} stroke={piece.outline} progress={progress} window={piece.outlineWindow} color={color} />
        ))}
        {plate.pieces.map((piece) => (
          <DrawnPath key={`${piece.id}-shade`} stroke={piece.shade} progress={progress} window={piece.shadeWindow} color={color} width={0.6} opacity={0.6} />
        ))}
        <DrawnPath stroke={plate.ledger} progress={progress} window={plate.ledgerWindow} color={color} width={0.9} />
        <DrawnPath stroke={plate.total} progress={progress} window={plate.totalWindow} color={SIGNAL_RED} width={1.3} />
      </Svg>
      {plate.pieces.map((piece) => (
        <PriceTag
          key={piece.id}
          x={piece.tagAt[0]}
          y={piece.tagAt[1]}
          scale={scale}
          tilt={piece.tilt}
          delayMs={piece.tagDelayMs}
          active={active}
          reduceMotion={reduceMotion}
        />
      ))}
      <Animated.Text
        style={[styles.label, { color: labelColor, left: 17 * scale, top: 14 * scale, fontSize: 7.5 * scale }, labelStyle]}>
        PLATE I
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { position: 'absolute', fontFamily: LABEL_FONT, letterSpacing: 2 },
});
