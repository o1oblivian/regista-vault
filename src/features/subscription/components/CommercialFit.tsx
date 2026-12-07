import { StyleSheet, Text, View } from 'react-native';

import { Spacing, Typography, useTheme } from '@/core/theme';
import {
  BUSINESS_TRADES,
  CREW_LABELS,
  CREW_SIZES,
  TRADE_LABELS,
  planForCrew,
  type BusinessTrade,
  type CrewSize,
} from '@/features/account/businessProfile';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { findTier } from '@/services/subscriptionService';

interface CommercialFitProps {
  trade: BusinessTrade | null;
  crew: CrewSize | null;
  onTrade: (trade: BusinessTrade) => void;
  onCrew: (crew: CrewSize) => void;
}

/** Asked before a Commercial plan can be chosen: the trade, and whether it is one person or a crew. */
export function CommercialFit({ trade, crew, onTrade, onCrew }: CommercialFitProps) {
  const colors = useTheme();
  const fit = crew ? findTier(planForCrew(crew)).name : null;

  return (
    <View style={styles.block}>
      <Text style={[styles.question, { color: colors.text }]}>What trade is this for?</Text>
      <ChoiceChips
        options={BUSINESS_TRADES.map((id) => ({ value: id, label: TRADE_LABELS[id] }))}
        selected={trade ?? undefined}
        onSelect={onTrade}
      />

      <Text style={[styles.question, { color: colors.text }]}>Who will use it?</Text>
      <ChoiceChips
        options={CREW_SIZES.map((id) => ({ value: id, label: CREW_LABELS[id] }))}
        selected={crew ?? undefined}
        onSelect={onCrew}
      />
      <Text style={[styles.note, { color: colors.textSecondary }]}>
        {fit
          ? `${crew === 'individual' ? 'One person' : 'A bigger crew'} fits ${fit}.`
          : 'Just me is one person. A bigger crew is anyone else who will open Regista for the business.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  question: { ...Typography.micro, marginTop: Spacing.one },
  note: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
});
