import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, Radius, THEME_PREFERENCES, Typography, useTheme, useThemePreference, type ThemePreference } from '@/core/theme';

const LABELS: Record<ThemePreference, string> = { system: 'System', light: 'Light', dark: 'Dark' };

/** Segmented control for the app theme: follow the system, or force Light or Dark. */
export function ThemeModeSelector() {
  const colors = useTheme();
  const { preference, setPreference } = useThemePreference();

  return (
    <View
      accessibilityRole="radiogroup"
      style={[styles.track, { backgroundColor: colors.backgroundSelected, borderColor: colors.border }]}>
      {THEME_PREFERENCES.map((option) => {
        const isSelected = option === preference;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
            onPress={() => setPreference(option)}
            style={[styles.segment, isSelected && { backgroundColor: colors.inverse }]}>
            <Text
              style={[
                styles.label,
                { color: isSelected ? colors.onInverse : colors.textSecondary },
                isSelected && styles.labelSelected,
              ]}>
              {LABELS[option]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    height: Control.chip,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.pill,
  },
  label: { ...Typography.label, fontSize: 11 },
  labelSelected: {},
});
