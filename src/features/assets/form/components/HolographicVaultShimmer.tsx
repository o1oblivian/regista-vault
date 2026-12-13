import { useEffect, useId, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, LinearGradient, Mask, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useThemeScheme } from '@/core/theme';

import { buildDotField } from '../holoDots';

const TAU = Math.PI * 2;

interface WaveSpec {
  /** One full trip round the orbit. A slow, unhurried glide. */
  durationMs: number;
  /** 1 drifts clockwise, -1 counter-clockwise. */
  direction: 1 | -1;
  /** Where on the orbit it starts, in radians. */
  phase: number;
  /** How far the centre travels from the middle, as a share of the frame. */
  orbitX: number;
  orbitY: number;
  /** How far the soft edge reaches from the centre, as a share of the frame. */
  radiusX: number;
  radiusY: number;
  /** How much the wave swells and narrows as it drifts. */
  breathe: number;
}

/** Two light waves going opposite ways round the frame at slightly different paces, so their overlap keeps changing. */
const WAVE_A: WaveSpec = { durationMs: 9500, direction: 1, phase: 0.4, orbitX: 0.34, orbitY: 0.24, radiusX: 0.58, radiusY: 0.5, breathe: 0.16 };
const WAVE_B: WaveSpec = { durationMs: 10800, direction: -1, phase: 2.7, orbitX: 0.4, orbitY: 0.3, radiusX: 0.52, radiusY: 0.44, breathe: 0.2 };
/** Where each wave rests when Reduce Motion is on, as a share of its orbit. */
const REST_A = 0.12;
const REST_B = 0.58;

interface GradientStop {
  offset: number;
  color: string;
  opacity: number;
}

interface HoloPalette {
  /** Dots resting between the waves. */
  base: readonly GradientStop[];
  /** Soft-edged light, centre first, fading to nothing at the rim. */
  waveA: readonly GradientStop[];
  waveB: readonly GradientStop[];
}

/** On the dark card: luminous pearl and silver, cyan, lavender and warm gold, with a touch of rose. */
const DARK: HoloPalette = {
  base: [
    { offset: 0, color: '#E6EAF2', opacity: 0.55 },
    { offset: 0.3, color: '#38BDF8', opacity: 0.42 },
    { offset: 0.55, color: '#C4CCDA', opacity: 0.5 },
    { offset: 0.78, color: '#C084FC', opacity: 0.42 },
    { offset: 1, color: '#E0BC5A', opacity: 0.5 },
  ],
  waveA: [
    { offset: 0, color: '#FFFFFF', opacity: 1 },
    { offset: 0.3, color: '#38BDF8', opacity: 0.95 },
    { offset: 0.55, color: '#C084FC', opacity: 0.75 },
    { offset: 0.78, color: '#F472B6', opacity: 0.4 },
    { offset: 1, color: '#F472B6', opacity: 0 },
  ],
  waveB: [
    { offset: 0, color: '#FFF6DC', opacity: 1 },
    { offset: 0.28, color: '#E0BC5A', opacity: 0.95 },
    { offset: 0.54, color: '#F472B6', opacity: 0.7 },
    { offset: 0.78, color: '#C084FC', opacity: 0.4 },
    { offset: 1, color: '#C084FC', opacity: 0 },
  ],
};

/**
 * On the light card the same idea in quieter tones: champagne gold, soft silver, and sky, lavender and rose that
 * are deep enough to read on white without ever turning into a dark patch.
 */
const LIGHT: HoloPalette = {
  base: [
    { offset: 0, color: '#B9A27A', opacity: 0.55 },
    { offset: 0.3, color: '#7CC4EC', opacity: 0.45 },
    { offset: 0.55, color: '#B0A8C8', opacity: 0.5 },
    { offset: 0.78, color: '#B79CF0', opacity: 0.42 },
    { offset: 1, color: '#C9A24B', opacity: 0.55 },
  ],
  waveA: [
    { offset: 0, color: '#7F8CA6', opacity: 1 },
    { offset: 0.3, color: '#2FA7E0', opacity: 0.9 },
    { offset: 0.55, color: '#8B6FE8', opacity: 0.7 },
    { offset: 0.78, color: '#E0709A', opacity: 0.38 },
    { offset: 1, color: '#E0709A', opacity: 0 },
  ],
  waveB: [
    { offset: 0, color: '#A07A1C', opacity: 1 },
    { offset: 0.28, color: '#C9A24B', opacity: 0.95 },
    { offset: 0.54, color: '#E0709A', opacity: 0.65 },
    { offset: 0.78, color: '#8B6FE8', opacity: 0.36 },
    { offset: 1, color: '#8B6FE8', opacity: 0 },
  ],
};

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

/** The colour stops of one gradient. A function, not a component, because the gradients want the stops as their direct children. */
function stopsOf(stops: readonly GradientStop[]) {
  return stops.map((stop) => <Stop key={stop.offset} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity} />);
}

/**
 * One soft-edged light wave: an ellipse filled with a radial gradient, riding a curved orbit round the frame.
 * Its position, size and strength come from a single shared phase, evaluated on the UI thread every frame.
 */
function Wave({
  spec,
  phase,
  width,
  height,
  gradientId,
}: {
  spec: WaveSpec;
  phase: SharedValue<number>;
  width: number;
  height: number;
  gradientId: string;
}) {
  const animatedProps = useAnimatedProps(() => {
    const theta = spec.phase + spec.direction * phase.get() * TAU;
    // Whole-number harmonics only, so the last frame of a loop meets the first without a jump.
    const swell = 1 + spec.breathe * Math.sin(2 * theta + 1.1);
    return {
      cx: width * (0.5 + spec.orbitX * Math.cos(theta) + 0.05 * Math.cos(2 * theta + 0.7)),
      cy: height * (0.5 + spec.orbitY * Math.sin(theta) + 0.04 * Math.sin(3 * theta)),
      rx: width * spec.radiusX * swell,
      ry: height * spec.radiusY * (2 - swell),
      opacity: 0.74 + 0.26 * Math.sin(2 * theta + spec.phase),
    };
  });

  return <AnimatedEllipse fill={`url(#${gradientId})`} animatedProps={animatedProps} />;
}

interface CanvasProps {
  width: number;
  height: number;
  phaseA: SharedValue<number>;
  phaseB: SharedValue<number>;
  palette: HoloPalette;
}

function HoloCanvas({ width, height, phaseA, phaseB, palette }: CanvasProps) {
  const uid = useId().replace(/[^A-Za-z0-9]/g, '');
  const ids = { base: `${uid}base`, waveA: `${uid}wa`, waveB: `${uid}wb`, dots: `${uid}dots` };
  const field = useMemo(() => buildDotField(width, height), [width, height]);

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient id={ids.base} x1="0" y1="0" x2="1" y2="1">
          {stopsOf(palette.base)}
        </LinearGradient>
        <RadialGradient id={ids.waveA} cx="0.5" cy="0.5" r="0.5" fx="0.42" fy="0.46">
          {stopsOf(palette.waveA)}
        </RadialGradient>
        <RadialGradient id={ids.waveB} cx="0.5" cy="0.5" r="0.5" fx="0.58" fy="0.44">
          {stopsOf(palette.waveB)}
        </RadialGradient>
        {/* The dot mesh is the stencil: colour only shows through the dots, and nothing is painted between them. */}
        <Mask id={ids.dots} x={0} y={0} width={width} height={height} maskUnits="userSpaceOnUse">
          {field.tiers.map((tier) => (
            <Path key={tier.opacity} d={tier.d} fill="#FFFFFF" fillOpacity={tier.opacity} />
          ))}
        </Mask>
      </Defs>
      <G mask={`url(#${ids.dots})`}>
        <Rect x={0} y={0} width={width} height={height} fill={`url(#${ids.base})`} />
        <Wave spec={WAVE_A} phase={phaseA} width={width} height={height} gradientId={ids.waveA} />
        <Wave spec={WAVE_B} phase={phaseB} width={width} height={height} gradientId={ids.waveB} />
      </G>
    </Svg>
  );
}

/**
 * A fine holographic micro-mesh over the empty Step 1 vault shield. Tiny dots on a 4px grid fill the whole frame,
 * lit by two soft iridescent waves that glide round it in opposite directions, each taking about ten seconds.
 * Nothing is painted between the dots, so the shield under them stays sharp and the card keeps its own surface,
 * dark or light. The waves run on the UI thread. It lives inside the empty-frame mark, so a chosen photo
 * unmounts it and stops them.
 */
export function HolographicVaultShimmer() {
  const scheme = useThemeScheme();
  const reduceMotion = useReducedMotion();
  const phaseA = useSharedValue(REST_A);
  const phaseB = useSharedValue(REST_B);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (reduceMotion) {
      phaseA.set(REST_A);
      phaseB.set(REST_B);
      return;
    }
    const glide = (durationMs: number) =>
      withRepeat(withTiming(1, { duration: durationMs, easing: Easing.inOut(Easing.sin), reduceMotion: ReduceMotion.Never }), -1, false);
    phaseA.set(0);
    phaseB.set(0);
    phaseA.set(glide(WAVE_A.durationMs));
    phaseB.set(glide(WAVE_B.durationMs));
    return () => {
      cancelAnimation(phaseA);
      cancelAnimation(phaseB);
    };
  }, [phaseA, phaseB, reduceMotion]);

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width: Math.round(width), height: Math.round(height) });
  };

  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={onLayout}
      style={StyleSheet.absoluteFill}>
      {size.width > 0 && size.height > 0 ? (
        <HoloCanvas width={size.width} height={size.height} phaseA={phaseA} phaseB={phaseB} palette={scheme === 'dark' ? DARK : LIGHT} />
      ) : null}
    </View>
  );
}
