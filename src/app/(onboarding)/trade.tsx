import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { Control, Spacing, Typography, useTheme } from '@/core/theme';
import {
  BUSINESS_TRADES,
  COMMERCIAL_TRADE_MAX,
  CREW_LABELS,
  CREW_SIZES,
  TRADE_LABELS,
  tradeForContinue,
  type BusinessTrade,
  type CrewSize,
} from '@/domain/account/businessProfile';
import { ChoiceChips } from '@/features/assets/form/components/ChoiceChips';
import { StepScreen } from '@/features/onboarding/components/StepScreen';

/** Slice 3, Commercial only: the trade, and whether it is one person or a bigger crew. */
export default function TradeStep() {
  const colors = useTheme();
  const [trade, setTrade] = useState<BusinessTrade | null>(null);
  const [custom, setCustom] = useState('');
  const [customFocused, setCustomFocused] = useState(false);
  const [crew, setCrew] = useState<CrewSize | null>(null);
  const savedTrade = tradeForContinue(trade, custom);

  const selectTrade = (next: BusinessTrade) => {
    setTrade(next);
    if (next !== 'other') {
      setCustom('');
      Keyboard.dismiss();
    }
  };

  const next = () => {
    if (!savedTrade || !crew) return;
    Keyboard.dismiss();
    router.push({ pathname: '/plan', params: { account: 'business', trade: savedTrade, crew } });
  };

  return (
    <StepScreen
      step={2}
      total={3}
      title="Tell us about the business"
      body="Pick the trade and who will use Regista. We use it to suggest Commercial Solo or Commercial Fleet."
      footer={
        <>
          <PrimaryButton label="Continue" onPress={next} disabled={!savedTrade || !crew} />
          <PrimaryButton label="Back" variant="secondary" onPress={router.back} />
        </>
      }>
      <Text style={[styles.question, { color: colors.text }]}>What trade is this for?</Text>
      <ChoiceChips
        options={BUSINESS_TRADES.map((id) => ({ value: id, label: TRADE_LABELS[id] }))}
        selected={trade ?? undefined}
        onSelect={selectTrade}
        wrap
        columns={2}
      />
      {trade === 'other' ? (
        <TextInput
          accessibilityLabel="Your trade or business type"
          autoCapitalize="words"
          autoCorrect
          autoFocus
          blurOnSubmit
          maxLength={COMMERCIAL_TRADE_MAX}
          onBlur={() => setCustomFocused(false)}
          onChangeText={setCustom}
          onFocus={() => setCustomFocused(true)}
          onSubmitEditing={() => Keyboard.dismiss()}
          placeholder="Enter your trade or business type (e.g. Landscaper, Cafe, Detailing)"
          placeholderTextColor={colors.textMuted}
          returnKeyType="done"
          selectionColor={colors.accent}
          style={[
            styles.input,
            { color: colors.text, borderBottomColor: customFocused ? colors.accent : colors.border },
          ]}
          value={custom}
        />
      ) : null}

      <Text style={[styles.question, { color: colors.text }]}>Who will use it?</Text>
      <ChoiceChips
        options={CREW_SIZES.map((id) => ({ value: id, label: CREW_LABELS[id] }))}
        selected={crew ?? undefined}
        onSelect={setCrew}
      />
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  question: { ...Typography.micro, marginTop: Spacing.two },
  input: {
    minHeight: Control.height,
    paddingHorizontal: 0,
    fontSize: 16,
    borderBottomWidth: 1,
  },
});
