import { Stack, router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/themed-view';
import { Spacing, useTheme } from '@/core/theme';
import { useActiveSubscription, useBusinessProfile } from '@/db/hooks';
import { useAuth } from '@/features/auth/AuthContext';

import { SubscriptionModal } from './components/SubscriptionModal';
import { planGate } from './planGate';
import { planChoiceMode } from './useChoosePlan';

/**
 * Wraps a screen that adds an item. A signed-in account with no plan sees the plan chooser first, in place of the
 * form; the moment a plan is active the form appears, with whatever was already scanned or chosen still in place.
 * Looking around the app needs no plan, so nothing else is wrapped.
 */
export function RequirePlan({ children }: { children: ReactNode }) {
  const colors = useTheme();
  const { status } = useAuth();
  const { data: plan } = useActiveSubscription();
  const { trade } = useBusinessProfile();
  const gate = planGate({ authStatus: status, plan, canChoose: planChoiceMode().canChoose });

  if (gate === 'open') return <>{children}</>;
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
          A plan is needed to add items. Choose one to carry on. You can still look around without one.
        </Text>
      </View>
      {/* Staying on this screen after a plan is chosen: the form takes its place as soon as the plan is active. */}
      <SubscriptionModal onChosen={() => undefined} defaultGroup={trade ? 'industrial' : 'residential'} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  intro: { paddingHorizontal: Spacing.three, paddingTop: Spacing.three },
  introText: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
