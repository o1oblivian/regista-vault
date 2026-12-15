import { StyleSheet, Text, View } from 'react-native';

import { Spacing, useTheme } from '@/core/theme';

import { PLAN_NEEDED_NOTICE } from '../planGate';

/** One quiet line above the item form once the free items are used, so the limit is known before the form is filled in. */
export function PlanNeededNotice() {
  const colors = useTheme();
  return (
    <View style={[styles.box, { borderColor: colors.tones.warning.border, backgroundColor: colors.backgroundElement }]}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>{PLAN_NEEDED_NOTICE}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: Spacing.three, marginTop: Spacing.two, borderWidth: 1, padding: Spacing.two + 2 },
  text: { fontSize: 13, lineHeight: 19 },
});
