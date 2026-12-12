import { useMemo } from 'react';
import type { PressableAndroidRippleConfig } from 'react-native';

import { useThemeScheme } from '@/core/theme';

const ON_DARK = 'rgba(255,255,255,0.14)';
const ON_LIGHT = 'rgba(0,0,0,0.10)';

/** A `#RRGGBB` colour at the given opacity, as `#RRGGBBAA`. Any other colour format is returned as it came. */
export function withAlpha(color: string, alpha: number): string {
  if (!/^#[0-9a-f]{6}$/i.test(color)) return color;
  const byte = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${color}${byte}`;
}

/**
 * Material touch feedback for a pressable surface: a soft ripple that follows the theme. iOS ignores the prop and
 * keeps each component's own opacity dip, so one line gives Android its native response and changes nothing else.
 */
export function useRipple(borderless = false): PressableAndroidRippleConfig {
  const scheme = useThemeScheme();
  return useMemo(() => ({ color: scheme === 'dark' ? ON_DARK : ON_LIGHT, borderless }), [scheme, borderless]);
}
