import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, Radius, Spacing, useTheme } from '@/core/theme';

import { listLabels } from '../extract/applyExtraction';
import type { AutofillState, ItemAutofill } from './useItemAutofill';

function message(state: Exclude<AutofillState, { status: 'idle' }>): string {
  switch (state.status) {
    case 'reading':
      return 'Reading the rating plate on this phone. You can carry on typing.';
    case 'filled': {
      const names = (entries: typeof state.filled) => listLabels(entries.map((entry) => entry.label));
      const confirmed = names(state.filled.filter((entry) => !entry.inferred && !entry.previous));
      const replaced = names(state.filled.filter((entry) => !entry.inferred && Boolean(entry.previous)));
      const guesses = state.filled.filter((entry) => entry.inferred);
      const inferred = names(guesses);
      const parts: string[] = [];
      if (confirmed) parts.push(`Filled in ${confirmed} from the ${state.source}.`);
      if (replaced) parts.push(`Replaced the earlier automatic ${replaced} with what the ${state.source} says.`);
      if (inferred) {
        parts.push(`Inferred ${inferred} from the ${state.source} — check ${guesses.length === 1 ? 'it' : 'them'} before saving.`);
      } else {
        parts.push(`Check ${state.filled.length === 1 ? 'it' : 'them'} before saving.`);
      }
      return parts.join(' ');
    }
    case 'nothing':
      return `Nothing new was clear enough to fill in from the ${state.source}.`;
    case 'failed':
      return 'Could not read that photo. Try again closer and without glare, or fill in the fields by hand.';
  }
}

/** What autofill did, above the fields it fills, with an Undo. Nothing is shown when it has not run. */
export function AutofillNotice({ autofill }: { autofill: ItemAutofill }) {
  const colors = useTheme();
  const { state } = autofill;
  if (state.status === 'idle') return null;

  return (
    <View
      style={[styles.box, { backgroundColor: colors.backgroundElement, borderColor: colors.border }]}
      accessibilityLiveRegion="polite">
      {state.status === 'reading' ? <ActivityIndicator size="small" color={colors.accent} /> : null}
      <Text style={[styles.text, { color: state.status === 'filled' ? colors.text : colors.textSecondary }]}>
        {message(state)}
      </Text>
      {state.status === 'reading' ? null : (
        <View style={styles.actions}>
          {state.status === 'filled' ? (
            <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={autofill.undo}>
              <Text style={[styles.action, { color: colors.accent }]}>Undo</Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={autofill.dismiss}>
            <Text style={[styles.action, { color: colors.textSecondary }]}>Dismiss</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.two, padding: Spacing.three, borderRadius: Radius.panel, borderWidth: StyleSheet.hairlineWidth },
  text: { fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: Spacing.four },
  action: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
