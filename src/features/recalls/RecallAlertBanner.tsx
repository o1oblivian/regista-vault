import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Control, LABEL_FONT, Spacing, useTheme } from '@/core/theme';

import { agencyLabel, type RecallMatch } from './recalls';

/** Black on the danger red keeps the text readable in both light and dark mode. */
const INK = '#000000';

interface Props {
  /** The unacknowledged matches to announce. Nothing renders when empty. */
  alerts: readonly RecallMatch[];
  onAcknowledge: () => void;
  /**
   * `list` names the item (or the count) because the banner sits above many items. `item` is already on the item,
   * so it speaks about "this item".
   */
  scope: 'list' | 'item';
}

function headline(alerts: readonly RecallMatch[], scope: Props['scope']): string {
  const first = alerts[0];
  if (!first) return '';
  if (scope === 'item') return alerts.length === 1 ? 'Recall notice for this item' : `${alerts.length} recall notices for this item`;
  return alerts.length === 1 ? `Recall notice: ${first.asset.name}` : `${alerts.length} of your items may be recalled`;
}

/**
 * A loud, high-contrast strip for recall matches the owner has not acknowledged. It stays until "Got it" (or until
 * the pair is marked "not my item" on the Recall Watch screen), and "Review" opens the full notice.
 */
export function RecallAlertBanner({ alerts, onAcknowledge, scope }: Props) {
  const colors = useTheme();
  const first = alerts[0];
  if (!first) return null;

  const detail = first.recall.hazard || first.recall.title;
  const extra = alerts.length > 1 && scope === 'item' ? ` +${alerts.length - 1} more` : '';

  return (
    <View
      accessibilityRole="alert"
      accessibilityLabel={`${headline(alerts, scope)}. ${agencyLabel(first.recall)}. ${detail}`}
      style={[styles.banner, { backgroundColor: colors.danger }]}>
      <Text style={[styles.kicker, { color: INK }]}>Recall alert</Text>
      <Text style={[styles.headline, { color: INK }]}>{headline(alerts, scope)}</Text>
      <Text numberOfLines={2} style={[styles.detail, { color: INK }]}>
        {agencyLabel(first.recall)}: {detail}
        {extra}
      </Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Review the recall notice"
          hitSlop={6}
          onPress={() => router.push('/recalls')}
          style={[styles.action, styles.primary, { backgroundColor: INK }]}>
          <Text style={[styles.actionLabel, { color: colors.danger }]}>Review</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Got it. Hide this alert"
          hitSlop={6}
          onPress={onAcknowledge}
          style={[styles.action, { borderColor: INK }]}>
          <Text style={[styles.actionLabel, { color: INK }]}>Got it</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.three, gap: Spacing.one },
  kicker: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
  headline: { fontSize: 17, fontWeight: '700', lineHeight: 22 },
  detail: { fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: 'row', gap: Spacing.two, paddingTop: Spacing.two },
  action: { height: Control.chip, paddingHorizontal: Control.pad, justifyContent: 'center', borderWidth: 1.5, borderColor: 'transparent' },
  primary: { borderColor: INK },
  actionLabel: { fontFamily: LABEL_FONT, fontSize: 11, letterSpacing: 1.8, textTransform: 'uppercase' },
});
