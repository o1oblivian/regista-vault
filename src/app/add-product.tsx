import { useLocalSearchParams } from 'expo-router';

import { GuidedAdd, type GuidedParams } from '@/features/add/GuidedAdd';
import { RequirePlan } from '@/features/subscription/RequirePlan';

/** A scanned product on its way into the portfolio: product, receipt, warranty card, then the details form. */
export default function AddProductRoute() {
  const params = useLocalSearchParams<GuidedParams>();
  return (
    <RequirePlan>
      <GuidedAdd params={params} />
    </RequirePlan>
  );
}
