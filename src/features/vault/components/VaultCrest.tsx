import { useEffect } from 'react';
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { HEADING_FONT, LABEL_FONT } from '@/core/theme';

const SHIELD = 'M100 6 L190 32 V118 C190 176 150 215 100 236 C50 215 10 176 10 118 V32 Z';
const SHIELD_INNER = 'M100 18 L178 41 V117 C178 169 143 203 100 222 C57 203 22 169 22 117 V41 Z';

const GOLD = '#C9A24B';
const GOLD_LIGHT = '#F0D98F';
const GOLD_DEEP = '#8A6A22';
/** Length of the shield outline, close enough that a dash travels the whole edge and then repeats. */
const PERIMETER = 640;

const AnimatedPath = Animated.createAnimatedComponent(Path);

/**
 * The marque: a gold-edged black shield with the name in the middle. `open` lifts the shackle. `sparkle` sends
 * one bright point and a few smaller glints around the thin edge.
 */
export function VaultCrest({
  width = 168,
  open = false,
  sparkle = false,
  label = 'VAULT',
}: {
  width?: number;
  open?: boolean;
  sparkle?: boolean;
  /** The small word under the rule. The Luxury lock sets it to LUXURY so the crest names the tab it guards. */
  label?: string;
}) {
  const height = (width * 240) / 200;
  const travel = useSharedValue(0);

  useEffect(() => {
    if (!sparkle) return;
    travel.set(
      withRepeat(withTiming(1, { duration: 4200, easing: Easing.linear, reduceMotion: ReduceMotion.System }), -1, false)
    );
  }, [sparkle, travel]);

  const sparkleProps = useAnimatedProps(() => ({ strokeDashoffset: -travel.get() * PERIMETER }));
  const microProps = useAnimatedProps(() => ({ strokeDashoffset: -travel.get() * PERIMETER * 1.7 }));

  return (
    <Svg width={width} height={height} viewBox="0 0 200 240">
      <Defs>
        <LinearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={GOLD_LIGHT} />
          <Stop offset="0.5" stopColor={GOLD} />
          <Stop offset="1" stopColor={GOLD_DEEP} />
        </LinearGradient>
        <LinearGradient id="crestBlack" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1B1B1B" />
          <Stop offset="1" stopColor="#050505" />
        </LinearGradient>
      </Defs>
      <Path d={SHIELD} fill="url(#crestBlack)" stroke="url(#crestGold)" strokeWidth={1.35} strokeLinejoin="round" />
      <Path d={SHIELD_INNER} fill="none" stroke="url(#crestGold)" strokeWidth={0.6} />
      {sparkle ? (
        <>
          <AnimatedPath
            d={SHIELD}
            fill="none"
            stroke="#FFF6D2"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeDasharray={`9 ${PERIMETER - 9}`}
            animatedProps={sparkleProps}
          />
          <AnimatedPath
            d={SHIELD}
            fill="none"
            stroke={GOLD_LIGHT}
            strokeWidth={1}
            strokeLinecap="round"
            strokeDasharray="2 34 1.2 52 2.4 78"
            animatedProps={microProps}
          />
        </>
      ) : null}
      <Rect x={87} y={78} width={26} height={20} fill="url(#crestGold)" />
      <Path
        d={open ? 'M92 78 V70 a8 8 0 0 1 16 0 V66' : 'M92 78 V70 a8 8 0 0 1 16 0 V78'}
        fill="none"
        stroke="url(#crestGold)"
        strokeWidth={1.6}
      />
      <SvgText
        x={100}
        y={134}
        fill="url(#crestGold)"
        fontFamily={HEADING_FONT}
        fontSize={25}
        letterSpacing={5}
        textAnchor="middle">
        REGISTA
      </SvgText>
      <Path d="M52 148 H148" stroke="url(#crestGold)" strokeWidth={0.7} />
      <SvgText x={100} y={170} fill={GOLD} fontFamily={LABEL_FONT} fontSize={10} letterSpacing={6} textAnchor="middle">
        {label}
      </SvgText>
    </Svg>
  );
}
