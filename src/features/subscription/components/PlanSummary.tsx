import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { Spacing, Typography, useTheme, useThemeScheme } from '@/core/theme';
import { includedTone, planTone } from '@/features/subscription/planAccents';
import { PLAN_DEVICE_LINE } from '@/features/subscription/planLayout';
import type { PlanGroup } from '@/types/subscription';

interface PlanSummaryProps {
  name: string;
  /** Price and renewal for the owner, or "Shared via Owner" plus the seat count for a linked account. */
  status: string;
  /** The seat count for the owner, or who pays for a linked account. */
  detail?: string;
  includes: readonly string[];
  /** Residential or Commercial, used for the top edge and the checkmarks. */
  group: PlanGroup;
  /** Set when this account inherits the plan. Draws the Included badge. */
  included?: boolean;
}

/** The plan as one card: the name, the status, and the benefits that belong to this plan. */
export function PlanSummary({ name, status, detail, includes, group, included = false }: PlanSummaryProps) {
  const { t } = useTranslation();
  const colors = useTheme();
  const scheme = useThemeScheme();
  const tone = planTone(group, scheme);
  const shared = includedTone(scheme);

  return (
    <View style={[styles.card, { backgroundColor: colors.backgroundElement, borderColor: colors.border, borderTopColor: tone.edge }]}>
      {included ? (
        <View style={[styles.included, { backgroundColor: shared.fill, borderColor: shared.edge }]}>
          <Text style={[styles.includedText, { color: shared.label }]}>{t('subscription.included')}</Text>
        </View>
      ) : null}
      <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
      <Text style={[styles.status, { color: colors.textSecondary }]}>{status}</Text>
      {detail ? <Text style={[styles.detail, { color: colors.text }]}>{detail}</Text> : null}
      <View style={[styles.rule, { backgroundColor: colors.border }]} />
      {includes.map((line) => (
        <View key={line} style={styles.line}>
          <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={tone.mark} size={14} />
          <Text style={[styles.lineText, { color: colors.text }]}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

/** Opens the privacy policy. The plan page does not repeat that policy. */
export function PlanDeviceLine() {
  const colors = useTheme();

  return (
    <Pressable accessibilityRole="link" hitSlop={LINK_HIT_SLOP} onPress={() => router.push('/privacy')}>
      <Text style={[styles.device, { color: colors.textSecondary }]}>{PLAN_DEVICE_LINE}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, padding: Spacing.four, borderWidth: StyleSheet.hairlineWidth, borderTopWidth: 2 },
  included: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  includedText: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.3 },
  name: { ...Typography.display, fontSize: 28, lineHeight: 32 },
  status: { fontSize: 15, lineHeight: 21 },
  detail: { fontSize: 15, lineHeight: 21, fontWeight: '600' },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: Spacing.one },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  lineText: { flex: 1, fontSize: 15, lineHeight: 21 },
  device: { fontSize: 14, lineHeight: 20, textDecorationLine: 'underline' },
});
