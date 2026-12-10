import { ThemedView } from '@/components/themed-view';
import { PlanBrowse } from '@/features/subscription/components/PlanBrowse';

/** Read-only comparison of every plan. Nothing on this screen can buy, change, or end a plan. */
export default function PlansFeaturesRoute() {
  return (
    <ThemedView style={{ flex: 1 }}>
      <PlanBrowse />
    </ThemedView>
  );
}
