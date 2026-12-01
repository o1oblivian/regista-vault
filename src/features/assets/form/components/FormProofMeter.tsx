import { StyleSheet, Text, View } from 'react-native';

import { LABEL_FONT, useTheme } from '@/core/theme';

import { PROOF_TIER_LABELS } from '../../logic/proofScore';
import type { ProofScore } from '../../logic/proofScore';

/** Live record strength on the add form, in one line: the score and the best next step. */
export function FormProofMeter({ proof }: { proof: ProofScore }) {
  const colors = useTheme();

  return (
    <View style={[styles.row, { borderColor: colors.border }]} accessible accessibilityLabel={`Record strength ${proof.score} of 100`}>
      <Text style={[styles.score, { color: colors.text }]}>{proof.score}</Text>
      <View style={styles.text}>
        <Text style={[styles.eyebrow, { color: colors.textMuted }]}>{`Record strength · ${PROOF_TIER_LABELS[proof.tier]}`}</Text>
        <Text style={[styles.next, { color: colors.textSecondary }]} numberOfLines={2}>
          {proof.next ? `${proof.next.hint} (+${proof.next.points})` : 'Everything an insurer or buyer asks for is here.'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  score: { fontSize: 28, minWidth: 44, textAlign: 'center' },
  text: { flex: 1, gap: 2 },
  eyebrow: { fontFamily: LABEL_FONT, fontSize: 10, letterSpacing: 1.6, textTransform: 'uppercase' },
  next: { fontSize: 13, lineHeight: 18 },
});