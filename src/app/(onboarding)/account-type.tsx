import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text } from 'react-native';

import { PrimaryButton } from '@/components/PrimaryButton';
import { LINK_HIT_SLOP } from '@/components/hitSlop';
import { LABEL_FONT, useTheme } from '@/core/theme';
import type { AccountType } from '@/domain/account/accountType';
import { AccountTypeSelector } from '@/features/account/AccountTypeSelector';
import { useAuth } from '@/features/auth/AuthContext';
import { setLocalOnly } from '@/features/auth/localOnly';
import { StepScreen } from '@/features/onboarding/components/StepScreen';
import { finishSetupWithCurrentPlan } from '@/features/onboarding/finishSetup';
import { STARTER_ITEM_LIMIT } from '@/features/subscription/planGate';
import { errorMessage } from '@/lib/errorMessage';
import { signOut } from '@/services/auth/authService';

/**
 * Residential or Commercial. A Residential account is finished here: it starts free, with no plan page in the way,
 * and opens the vault. A Commercial account asks about the trade first, then shows the Commercial plans.
 */
export default function AccountTypeStep() {
  const db = useSQLiteContext();
  const colors = useTheme();
  const { status, user } = useAuth();
  const [account, setAccount] = useState<AccountType | null>(null);
  const [isFinishing, setIsFinishing] = useState(false);

  const leave = () => {
    if (status === 'signedIn') void signOut();
    else setLocalOnly(false);
  };

  const next = async () => {
    if (account === 'business') {
      router.push({ pathname: '/trade', params: { account: 'business' } });
      return;
    }
    if (account !== 'personal' || isFinishing) return;
    setIsFinishing(true);
    try {
      await finishSetupWithCurrentPlan(db, status === 'signedIn' && user ? user.id : null, { account: 'personal', trade: null, crew: null });
      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert('Could not finish setup', errorMessage(error));
      setIsFinishing(false);
    }
  };

  return (
    <StepScreen
      step={1}
      total={account === 'business' ? 3 : 1}
      title="What will you keep on record?"
      body={`Residential is for your home. Commercial is for a trade or business. This sets your categories. Your first ${STARTER_ITEM_LIMIT} items are free, with no plan needed.`}
      footer={
        <>
          <PrimaryButton
            label={account === 'personal' ? 'Open my vault' : 'Continue'}
            onPress={() => void next()}
            disabled={account === null}
            loading={isFinishing}
          />
          <Pressable accessibilityRole="button" hitSlop={LINK_HIT_SLOP} onPress={leave} disabled={isFinishing}>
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
