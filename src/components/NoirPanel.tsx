import { useContext, useMemo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { ThemeContext } from '@/core/theme/ThemeContext';
import { applyAccent } from '@/core/theme/accents';
import { Colors } from '@/core/theme/tokens';

interface NoirPanelProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * A full-bleed panel for the cost basis and the tab heroes. Dark keeps the black band. Light uses navy, so the
 * ivory page keeps its heritage contrast. Everything inside is drawn with the dark palette, so charts, text and
 * badges stay legible without each one knowing about the panel.
 */
export function NoirPanel({ children, style }: NoirPanelProps) {
  const parent = useContext(ThemeContext);
  const light = parent?.scheme === 'light';
  const background = light ? Colors.light.brand : Colors.dark.background;
  const value = useMemo(
    () =>
      parent
        ? {
            ...parent,
            scheme: 'dark' as const,
            colors: { ...applyAccent(Colors.dark, 'dark', parent.accent), background },
          }
        : null,
    [parent, background]
  );

  // On a dark page the panel is the page's own colour, so a hairline above and below keeps it a distinct band.
  const edge = parent?.scheme === 'dark' ? { borderColor: Colors.dark.border, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth } : null;
  const panel = <View style={[styles.panel, { backgroundColor: background }, edge, style]}>{children}</View>;
  return value ? <ThemeContext.Provider value={value}>{panel}</ThemeContext.Provider> : panel;
}

const styles = StyleSheet.create({
  panel: { overflow: 'hidden' },
});
