import { Stack, router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/ThemedView';
import { Spacing, useTheme } from '@/core/theme';
import { useAssets, useBusinessProfile } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';

import { SubscriptionModal } from './components/SubscriptionModal';
import { STARTER_ITEM_LIMIT, planGate, starterItemCount } from './planGate';
import { planChoiceMode } from './useChoosePlan';
import { useEffectiveTierId } from './usePlan';

/**
 * Wraps a screen that adds an item. A signed-in account with no plan can add until its own starter allowance is
 * used (the sample collection and another account's items do not count). A partner or technician covered by the
 * owner's paid household plan is already entitled, so the chooser stays closed. After the free items are used
 * with no plan, the plan chooser takes the place of the form. Looking around, editing and exporting never need a plan.
 */
export function RequirePlan({ children }: { children: ReactNode }) {
  const colors = useTheme();
  const { status } = useAuth();
  const tierId = useEffectiveTierId();
  const plan = tierId === undefined ? undefined : tierId === null ? null : { tierId };
  const { trade } = useBusinessProfile();
  const [opened, setOpened] = useState(false);
  const { data: items } = useAssets();
  const itemCount = items === undefined ? undefined : starterItemCount(items);
  const gate = planGate({ authStatus: status, plan, canChoose: planChoiceMode().canChoose, itemCount });

  // Once the form is open it stays open: saving the last free item must not swap the form for the plan chooser
  // before the screen has a chance to close.
  if (gate === 'open' && !opened) setOpened(true);
  if (gate === 'open' || opened) return <>{children}</>;
  if (gate === 'checking') return <ThemedView style={styles.screen} />;

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          title: 'Choose a plan',
          headerBackVisible: false,
          headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} />,
        }}
      />
      <View style={styles.intro}>
        <Text style={[styles.introText, { color: colors.textSecondary }]}>
          {`You have used your ${STARTER_ITEM_LIMIT} free items. Choose a plan to keep adding. Everything you have added stays yours, and you can still view, edit and export it without a plan.`}
        </Text>
      </View>
      {/* The purchase publishes the plan immediately, and this form takes the place of the chooser. */}
      <SubscriptionModal onChosen={() => undefined} defaultGroup={trade ? 'industrial' : 'residential'} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  intro: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three },
  introText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
