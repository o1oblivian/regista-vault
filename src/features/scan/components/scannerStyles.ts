/**
 * Colours and styles for the scanner screen, kept apart so the scanner file holds only behaviour.
 */

import { StyleSheet } from 'react-native';

import { LABEL_FONT, Spacing } from '@/core/theme';

const MASK = 'rgba(0,0,0,0.46)';
const PILL = 'rgba(28,28,30,0.88)';
export const ON_CAMERA = '#FFFFFF';
export const RED = '#FF3B3F';

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 40,
    paddingTop: Spacing.one,
  },
  chromeButton: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chromeLabel: {
    color: ON_CAMERA,
    fontSize: 16,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  topChrome: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 2 },
  torchSpacer: { width: 44 },
  maskFlex: { flex: 1, backgroundColor: MASK },
  frameRow: { flexDirection: 'row' },
  maskSide: { flex: 1, backgroundColor: MASK },
  window: { backgroundColor: 'transparent' },
  windowClip: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  mark: { position: 'absolute', width: 12, height: 12, alignItems: 'center', justifyContent: 'center' },
  markTop: { top: -6, left: '50%', marginLeft: -6 },
  markBottom: { bottom: -6, left: '50%', marginLeft: -6 },
  markLeft: { left: -6, top: '50%', marginTop: -6 },
  markRight: { right: -6, top: '50%', marginTop: -6 },
  markAcross: { position: 'absolute', width: 12, height: 1, backgroundColor: ON_CAMERA },
  markDown: { position: 'absolute', width: 1, height: 12, backgroundColor: ON_CAMERA },
  dock: { alignItems: 'center', paddingTop: Spacing.four },
  zoom: {
    minWidth: 48,
    height: 40,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PILL,
    borderRadius: 24,
  },
  zoomLabel: { color: ON_CAMERA, fontSize: 15, fontWeight: '600' },
  helpPill: {
    maxWidth: '86%',
    backgroundColor: PILL,
    borderRadius: 22,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    marginBottom: Spacing.two,
    alignItems: 'center',
  },
  helpText: { color: ON_CAMERA, fontSize: 14, lineHeight: 19, textAlign: 'center' },
  dockGap: { flex: 1 },
  namePill: {
    maxWidth: '86%',
    backgroundColor: PILL,
    borderRadius: 22,
    paddingHorizontal: Spacing.four,
    paddingVertical: 10,
    marginBottom: Spacing.two,
  },
  nameText: {
    color: ON_CAMERA,
    fontFamily: LABEL_FONT,
    fontSize: 13,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  manual: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.three },
  manualLabel: {
    color: ON_CAMERA,
    fontSize: 15,
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  permission: { padding: Spacing.four, gap: Spacing.three },
  permissionText: { color: ON_CAMERA, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  manualOutline: {
    minHeight: 52,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: ON_CAMERA,
  },
});
