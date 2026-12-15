import { useLocalSearchParams } from 'expo-router';

import { GuidedAdd } from '@/features/add/GuidedAdd';
import { type GuidedParams } from '@/features/add/guidedParams';

/** A scanned product on its way into the portfolio: product, receipt, warranty card, then the details form. */
export default function AddProductRoute() {
  const params = useLocalSearchParams<GuidedParams>();
  return <GuidedAdd params={params} />;
}
