import { Redirect } from 'expo-router';

import { OpenTimestamps } from '@/features/analytics/OpenTimestamps';

/** Development only. Any other build sends the person back to the app. */
export default function AnalyticsCheckRoute() {
  if (!__DEV__) return <Redirect href="/(tabs)" />;
  return <OpenTimestamps />;
}
