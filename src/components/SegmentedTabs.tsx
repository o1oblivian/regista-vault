import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useRipple } from '@/components/useRipple';
import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { haptics } from '@/lib/haptics';

interface SegmentedTabsProps<Id extends string> {
  /** `tint` colours this tab's label and underline while it is the chosen one. The others use the accent. */
  options: readonly { id: Id; label: string; tint?: string }[];
  value: Id;
  onChange: (id: Id) => void;
}

/** A few tracked labels sharing the width, the chosen one underlined. Used to switch between views of one screen. */
export function SegmentedTabs<Id extends string>({ options, value, onChange }: SegmentedTabsProps<Id>) {
  const colors = useTheme();
  const ripple = useRipple();

  return (
    <View style={styles.row} accessibilityRole="tablist">
      {options.map((option) => {
        const isSelected = option.id === value;
        const chosen = option.tint ?? colors.accent;
        return (
          <Pressable
            key={option.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            android_ripple={ripple}
            onPress={() => {
              if (!isSelected) haptics.select();
              onChange(option.id);
            }}
            style={[styles.tab, { borderBottomColor: isSelected ? chosen : colors.border }]}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.label, { color: isSelected ? chosen : colors.textMuted }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: Control.pad },
  tab: { flex: 1, height: Control.chip, alignItems: 'center', justifyContent: 'center', paddingHorizontal: Spacing.two, borderBottomWidth: 2 },
  label: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase' },
});
