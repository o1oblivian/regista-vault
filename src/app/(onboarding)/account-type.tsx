import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, useTheme } from '@/core/theme';
import type { AccountType } from '@/domain/account/accountType';
import { AccountTypeSelector } from '@/features/account/AccountTypeSelector';
import { useAuth } from '@/features/auth/AuthContext';
import { setLocalOnly } from '@/features/auth/localOnly';
import { StepScreen } from '@/features/onboarding/components/StepScreen';
import { signOut } from '@/services/auth/authService';

/** Slice 2: Residential or Commercial. Residential goes straight to the plans; Commercial asks about the trade first. */
export default function AccountTypeStep() {
  const colors = useTheme();
  const { status } = useAuth();
  const [account, setAccount] = useState<AccountType | null>(null);

  const leave = () => {
    if (status === 'signedIn') void signOut();
    else setLocalOnly(false);
  };

  const next = () => {
    if (account === 'business') router.push({ pathname: '/trade', params: { account: 'business' } });
    else if (account === 'personal') router.push({ pathname: '/plan', params: { account: 'personal' } });
  };

  return (
    <StepScreen
      step={1}
      total={account === 'business' ? 3 : 2}
      title="What will you keep on record?"
      body="Residential is for your home. Commercial is for a trade or business. This sets your categories and the plans you can choose."
      footer={
        <>
          <PrimaryButton label="Continue" onPress={next} disabled={account === null} />
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={leave}>
            <Text style={[styles.link, { color: colors.text }]}>Use a different account</Text>
          </Pressable>
        </>
      }>
      <AccountTypeSelector value={account} onChange={setAccount} />
    </StepScreen>
  );
}

const styles = StyleSheet.create({
  link: {
    fontFamily: LABEL_FONT,
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingVertical: 10,
  },
});
