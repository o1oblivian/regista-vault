import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

/**
 * Eases a number from where it last was to `target` over `durationMs` (ease-out cubic).
 * Under Reduce Motion the target is returned immediately. Keep the caller a tiny leaf component:
 * this re-renders once per frame while it runs.
 */
export function useCountUp(target: number, durationMs = 800): number {
  const reduceMotion = useReducedMotion();
  const [value, setValue] = useState(0);
  const lastValue = useRef(0);

  useEffect(() => {
    if (reduceMotion) {
      lastValue.current = target;
      return;
    }

    const from = lastValue.current;
    const startedAt = Date.now();
    let frame = 0;

    const tick = () => {
      const progress = Math.min((Date.now() - startedAt) / durationMs, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = from + (target - from) * eased;
      lastValue.current = next;
      setValue(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs, reduceMotion]);

  return reduceMotion ? target : value;
}
