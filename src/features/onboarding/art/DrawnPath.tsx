import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import { Path } from 'react-native-svg';

import type { DrawWindow } from './collectionArt';
import type { Stroke } from './strokeKit';

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface DrawnPathProps {
  stroke: Stroke;
  /** The whole drawing's progress, 0 to 1. */
  progress: SharedValue<number>;
  /** The part of the drawing in which this stroke is being drawn. */
  window: DrawWindow;
  color: string;
  width?: number;
  opacity?: number;
}

/**
 * One stroke that draws itself on. The dash is as long as the line, then slid along: its far end is the pen
 * point. Before its turn the stroke is held a little past empty so the round cap leaves no dot at the start.
 */
export function DrawnPath({ stroke, progress, window, color, width = 1.2, opacity = 1 }: DrawnPathProps) {
  const dash = stroke.length + 1;
  const animatedProps = useAnimatedProps(() => {
    const local = Math.min(Math.max((progress.get() - window.from) / (window.to - window.from), 0), 1);
    const eased = 1 - (1 - local) * (1 - local);
    return { strokeDashoffset: dash * (1 - eased) + (local === 0 ? 2 : 0) };
  });

  return (
    <AnimatedPath
      d={stroke.d}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeOpacity={opacity}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeDasharray={`${dash} ${dash}`}
      animatedProps={animatedProps}
    />
  );
}
