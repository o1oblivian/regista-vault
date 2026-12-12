import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Typography, useTheme } from '@/core/theme';
import { useCountUp } from '@/hooks/use-count-up';

const SIZE = 96;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const CENTER = SIZE / 2;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Circular 0-100 gauge in the accent color. The arc sweeps in and the number counts up. */
export function ProofRing({ score }: { score: number }) {
  const colors = useTheme();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withTiming(score / 100, { duration: 900, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System })
    );
  }, [score, progress]);

  const arcProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRCUMFERENCE * (1 - progress.get()),
  }));

  return (
    <View style={styles.container} accessible accessibilityLabel={`Proof score ${score} out of 100`}>
      <Svg width={SIZE} height={SIZE}>
        <Circle cx={CENTER} cy={CENTER} r={RADIUS} stroke={colors.border} strokeWidth={STROKE} fill="none" />
        <AnimatedCircle
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          stroke={colors.accent}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          rotation={-90}
          originX={CENTER}
          originY={CENTER}
          fill="none"
          animatedProps={arcProps}
        />
      </Svg>
      <View style={styles.center}>
        <ScoreNumber score={score} />
        <Text style={[styles.outOf, { color: colors.textMuted }]}>OF 100</Text>
      </View>
    </View>
  );
}

/** Isolated so the per-frame count-up re-renders only the digits. */
function ScoreNumber({ score }: { score: number }) {
  const colors = useTheme();
  const shown = useCountUp(score, 900);
  return <Text style={[styles.score, { color: colors.text }]}>{Math.round(shown)}</Text>;
}

const styles = StyleSheet.create({
  container: { width: SIZE, height: SIZE },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  score: { ...Typography.display, fontSize: 34, lineHeight: 38 },
  outOf: { ...Typography.micro, fontSize: 10, letterSpacing: 1.2 },
});
