import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SETTING_ROW_INDENT } from '@/components/SettingRow';
import { ACCENT_IDS, ACCENTS, accentLabelKey, Spacing, Typography, useAccent, useTheme, useThemeScheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

const SWATCH = 40;

/** Eight editorial accents in rows of four. Only the accent changes; status colors keep their meaning. */
export function AccentSelector() {
  const colors = useTheme();
  const scheme = useThemeScheme();
  const { t } = useTranslation();
  const { accent, setAccent } = useAccent();

  return (
    <View accessibilityRole="radiogroup" style={styles.row}>
      {ACCENT_IDS.map((id) => {
        const isSelected = id === accent;
        const label = t(accentLabelKey(id, scheme));
        return (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ selected: isSelected }}
            onPress={() => {
              haptics.select();
              setAccent(id);
            }}
            style={styles.option}>
            <View
              style={[
                styles.ring,
                { borderColor: isSelected ? colors.text : 'transparent' },
              ]}>
              <View style={[styles.swatch, { backgroundColor: ACCENTS[id][scheme].color }]} />
            </View>
            <Text
              style={[styles.label, { color: isSelected ? colors.text : colors.textSecondary }]}
              numberOfLines={2}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Spacing.three,
    paddingTop: Spacing.one,
    marginLeft: -SETTING_ROW_INDENT,
  },
  option: { alignItems: 'center', gap: Spacing.two, width: '25%', paddingHorizontal: Spacing.one },
  ring: {
    width: SWATCH + 10,
    height: SWATCH + 10,
    borderRadius: (SWATCH + 10) / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: { width: SWATCH, height: SWATCH, borderRadius: SWATCH / 2 },
  label: {
    ...Typography.label,
    fontSize: 11,
    letterSpacing: 0,
    lineHeight: 14,
    textAlign: 'center',
    textTransform: 'none',
  },
});
