import { StyleSheet } from 'react-native';

import { Spacing } from '@/core/theme';

/** Styles shared by the steps of the add-item wizard. */
export const stepStyles = StyleSheet.create({
  block: { gap: Spacing.four },
  hint: { fontSize: 13, lineHeight: 18 },
  error: { fontSize: 12 },
  extended: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  extendedText: { flex: 1, gap: Spacing.one },
  extendedTitle: { fontSize: 16 },
});
