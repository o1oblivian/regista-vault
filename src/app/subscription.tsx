import { ThemedView } from '@/components/ThemedView';
import { SubscriptionModal } from '@/features/subscription/components/SubscriptionModal';

/** Plan chooser, presented as a modal from Settings. */
export default function SubscriptionRoute() {
  return (
    <ThemedView style={{ flex: 1 }}>
      <SubscriptionModal />
    </ThemedView>
  );
}
