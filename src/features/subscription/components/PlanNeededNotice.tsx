import { Pressable, StyleSheet, Text } from 'react-native';

import { LABEL_FONT, Spacing, useTheme } from '@/core/theme';
import { useAuth } from '@/features/auth/AuthContext';

import { offerPlanUpsell } from '../offerPlanUpsell';
import {
  COMMERCIAL_PLAN_NOTICE,
  PLAN_NEEDED_NOTICE,
  planApproachingNotice,
} from '../planGate';
import { commercialPlanUpsellCopy } from '../planUpsell';

type NoticeKind = 'needed' | 'approaching' | 'commercial';

/** One quiet line above the item form: hard limit, soft countdown, or Commercial setup without a plan. */
export function PlanNeededNotice({ kind = 'needed', itemCount = 0 }: { kind?: NoticeKind; itemCount?: number }) {
  const colors = useTheme();
  const { status } = useAuth();
  const signedIn = status === 'signedIn';
  const text =
    kind === 'needed'
      ? PLAN_NEEDED_NOTICE
      : kind === 'commercial'
        ? COMMERCIAL_PLAN_NOTICE
        : planApproachingNotice(itemCount);
  const tappable = kind === 'commercial' || kind === 'approaching';

  return (
    <Pressable
      disabled={!tappable}
      onPress={
        tappable
          ? () =>
              offerPlanUpsell(
                signedIn,
                kind === 'commercial'
                  ? commercialPlanUpsellCopy()
                  : {
                      title: 'Remove the item limit',
                      message: planApproachingNotice(itemCount),
                      action: signedIn ? 'Choose a plan' : 'Create free account',
                    },
                kind === 'commercial' ? 'industrial' : 'residential'
              )
          : undefined
      }
      style={[styles.box, { borderColor: colors.tones.warning.border, backgroundColor: colors.backgroundElement }]}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>{text}</Text>
      {tappable ? <Text style={[styles.action, { color: colors.text }]}>Choose a plan</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { marginHorizontal: Spacing.three, marginTop: Spacing.two, borderWidth: 1, padding: Spacing.two + 2, gap: 6 },
  text: { fontSize: 13, lineHeight: 19 },
  action: { fontFamily: LABEL_FONT, fontSize: 12, letterSpacing: 1.4, textTransform: 'uppercase' },
});
