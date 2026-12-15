import Svg, { Path, Rect } from 'react-native-svg';

import { SIGNAL_RED } from '@/core/theme';

import type { WelcomeStep } from '../welcomeSteps';

/** A line drawing for one intro slide. Drawn here so it shows on Android, where the system symbol font does not. */
export function SlideMark({ id, color }: { id: WelcomeStep['id']; color: string }) {
  const common = { fill: 'none' as const, stroke: color, strokeWidth: 1.4 };
  return (
    <Svg width={56} height={56} viewBox="0 0 56 56">
      {id === 'scan' ? (
        <>
          <Path d="M8 18 V8 H18 M38 8 H48 V18 M48 38 V48 H38 M18 48 H8 V38" {...common} />
          <Path d="M17 20 V36 M22 20 V36 M26 20 V36 M32 20 V36 M36 20 V36 M39 20 V36" {...common} />
          <Path d="M10 28 H46" {...common} stroke={SIGNAL_RED} />
        </>
      ) : null}
      {id === 'total' ? (
        <>
          <Rect x={10} y={12} width={36} height={6} {...common} />
          <Rect x={10} y={25} width={28} height={6} {...common} />
          <Rect x={10} y={38} width={22} height={6} {...common} />
        </>
      ) : null}
      {id === 'packs' ? (
        <>
          <Path d="M16 8 H34 L44 18 V48 H16 Z" {...common} />
          <Path d="M34 8 V18 H44" {...common} />
          <Path d="M22 34 L27 39 L36 28" {...common} />
        </>
      ) : null}
    </Svg>
  );
}
