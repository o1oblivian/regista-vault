import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Spacing, Typography, useTheme } from '@/core/theme';
import { BUSINESS_TRADES, TRADE_LABELS, type BusinessTrade } from '@/domain/account/businessProfile';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';

interface TradePromptProps {
  planName: string;
  trade: BusinessTrade | null;
  onTrade: (trade: BusinessTrade) => void;
  onContinue: () => void;
  onSkip: () => void;
  busy?: boolean;
}

/** Optional, after a Commercial plan is chosen. The plan already says whether it is one account or a fleet. */
export function TradePrompt({ planName, trade, onTrade, onContinue, onSkip, busy = false }: TradePromptProps) {
  const colors = useTheme();

  return (
    <View style={styles.block}>
      <Text style={[styles.kicker, { color: colors.textMuted }]}>{planName}</Text>
      <Text style={[styles.question, { color: colors.text }]}>What trade is this for?</Text>
      <Text style={[styles.note, { color: colors.textSecondary }]}>Optional. The plan is already chosen.</Text>
      <ChoiceChips
        options={BUSINESS_TRADES.map((id) => ({ value: id, label: TRADE_LABELS[id] }))}
        selected={trade ?? undefined}
        onSelect={onTrade}
        wrap
        columns={2}
      />
      <PrimaryButton label="Continue" onPress={onContinue} disabled={!trade || busy} loading={busy && trade !== null} />
      <PrimaryButton label="Skip" variant="secondary" onPress={onSkip} disabled={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  kicker: { ...Typography.micro },
  question: { ...Typography.display, fontSize: 28, lineHeight: 32 },
  note: { fontSize: 14, lineHeight: 20 },
});
