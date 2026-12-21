import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Radius, Spacing, useTheme } from '@/core/theme';

import { listLabels } from './applyExtraction';
import type { ExtractionState } from './useExtraction';

interface ExtractionNoticeProps {
  state: ExtractionState;
  /** What was read: "receipt", "label". */
  subject: string;
  /** True when the photo itself is kept (a receipt), so the failure message can say so. */
  photoSaved?: boolean;
  /** Puts back what the read filled in. */
  onUndo: () => void;
  onDismiss: () => void;
}

/**
 * One quiet line under a capture. It says a read is under way (the form stays usable), what was filled in with an Undo,
 * or that nothing could be read. A build with no reader shows nothing at all.
 */
export function ExtractionNotice({ state, subject, photoSaved = false, onUndo, onDismiss }: ExtractionNoticeProps) {
  const colors = useTheme();
  if (state.status === 'idle') return null;
  if (state.status === 'done' && state.outcome.status === 'unavailable') return null;

  const box = [styles.box, { backgroundColor: colors.backgroundElement, borderColor: colors.border }];

  if (state.status === 'reading') {
    return (
      <View style={box} accessibilityLiveRegion="polite">
        <ActivityIndicator size="small" color={colors.accent} />
        <Text style={[styles.text, { color: colors.textSecondary }]}>
          Reading the {subject}. You can carry on typing; nothing waits for this.
        </Text>
      </View>
    );
  }

  const filled = state.applied?.filled ?? [];
  if (filled.length > 0) {
    return (
      <View style={box} accessibilityLiveRegion="polite">
        <Text style={[styles.text, { color: colors.text }]}>
          Filled in {listLabels(filled)} from the {subject}. Check {filled.length === 1 ? 'it' : 'them'}; every field stays editable.
        </Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={onUndo}>
            <Text style={[styles.action, { color: colors.accent }]}>Undo</Text>
          </Pressable>
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={onDismiss}>
            <Text style={[styles.action, { color: colors.textSecondary }]}>Dismiss</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (state.outcome.status === 'found') return null;

  return (
    <View style={box} accessibilityLiveRegion="polite">
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        Could not read details from this {subject}.{photoSaved ? ' The photo is saved either way.' : ''} Fill in the fields by hand.
      </Text>
      <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={onDismiss}>
        <Text style={[styles.action, { color: colors.textSecondary }]}>Dismiss</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radius.panel,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: Spacing.four },
  action: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
