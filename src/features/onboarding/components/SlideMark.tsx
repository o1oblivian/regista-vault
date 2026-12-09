import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { WelcomeStep } from '../welcomeSteps';

/** A line drawing for one intro slide. Drawn here so it shows on Android, where the system symbol font does not. */
export function SlideMark({ id, color }: { id: WelcomeStep['id']; color: string }) {
  const common = { fill: 'none' as const, stroke: color, strokeWidth: 1.4 };
  return (
    <Svg width={56} height={56} viewBox="0 0 56 56">
      {id === 'collection' ? (
        <>
          <Rect x={10} y={12} width={36} height={6} {...common} />
          <Rect x={10} y={25} width={28} height={6} {...common} />
          <Rect x={10} y={38} width={22} height={6} {...common} />
        </>
      ) : null}
      {id === 'proof' ? (
        <>
          <Path d="M16 8 H34 L44 18 V48 H16 Z" {...common} />
          <Path d="M34 8 V18 H44" {...common} />
          <Path d="M22 34 L27 39 L36 28" {...common} />
        </>
      ) : null}
      {id === 'service' ? (
        <>
          <Rect x={10} y={14} width={36} height={32} {...common} />
          <Path d="M10 24 H46" {...common} />
          <Path d="M20 10 V18 M36 10 V18" {...common} />
          <Circle cx={22} cy={34} r={1.6} fill={color} stroke="none" />
          <Circle cx={34} cy={34} r={1.6} fill={color} stroke="none" />
        </>
      ) : null}
      {id === 'vault' ? <Path d="M28 6 L46 12 V30 C46 42 38 50 28 54 C18 50 10 42 10 30 V12 Z" {...common} /> : null}
      {id === 'guard' ? (
        <>
          <Rect x={16} y={26} width={24} height={18} rx={2} {...common} />
          <Path d="M22 26 V18 A6 6 0 0 1 34 18 V26" {...common} />
          <Circle cx={28} cy={35} r={1.6} fill={color} stroke="none" />
        </>
      ) : null}
      {id === 'filing' ? (
        <>
          <Path d="M12 14 V46 M28 14 V46 M44 14 V46" {...common} />
          <Path d="M12 22 H22 M28 30 H38 M44 38 H50" {...common} />
        </>
      ) : null}
    </Svg>
  );
}
