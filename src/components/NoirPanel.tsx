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
 * A full-bleed black panel, like the dark sections of a watchmaker's site. Everything inside it is drawn with
 * the dark palette whichever theme the app is in, so charts, text and badges stay legible without each one
 * knowing about the panel.
 */
export function NoirPanel({ children, style }: NoirPanelProps) {
  const parent = useContext(ThemeContext);
  const value = useMemo(
    () =>
      parent
        ? { ...parent, scheme: 'dark' as const, colors: applyAccent(Colors.dark, 'dark', parent.accent) }
        : null,
    [parent]
  );

  // On a dark page the panel is the page's own colour, so a hairline above and below keeps it a distinct band.
  const edge = parent?.scheme === 'dark' ? { borderColor: Colors.dark.border, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth } : null;
  const panel = <View style={[styles.panel, { backgroundColor: Colors.dark.background }, edge, style]}>{children}</View>;
  return value ? <ThemeContext.Provider value={value}>{panel}</ThemeContext.Provider> : panel;
}

const styles = StyleSheet.create({
  panel: { overflow: 'hidden' },
});
