/**
 * Styles shared by the steps of the guided add.
 */

import { StyleSheet } from 'react-native';

import { HEADING_FONT, LABEL_FONT, SERIF_FONT, Spacing } from '@/core/theme';

export const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  progress: { flexDirection: 'row', gap: Spacing.two },
  progressCell: { flex: 1, gap: 6 },
  bar: { height: 3 },
  progressLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  title: { fontFamily: HEADING_FONT, fontSize: 24, lineHeight: 30, marginTop: Spacing.two },
  heading: { fontSize: 16, fontWeight: '600' },
  why: { fontFamily: SERIF_FONT, fontSize: 17, lineHeight: 25 },
  heroFrame: { gap: 6 },
  hero: { width: '100%', height: 220 },
  standIn: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  name: { fontSize: 18, fontWeight: '600', lineHeight: 24 },
  facts: { gap: 10 },
  note: { fontSize: 13, lineHeight: 18 },
  frame: { width: '100%', aspectRatio: 4 / 3, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  frameImage: { ...StyleSheet.absoluteFill },
  skip: { alignItems: 'center', paddingVertical: Spacing.two },
  skipText: { fontSize: 14, textDecorationLine: 'underline' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.three, borderTopWidth: StyleSheet.hairlineWidth },
  switchText: { flex: 1, gap: 2 },
});
