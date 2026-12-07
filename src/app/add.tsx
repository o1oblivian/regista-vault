import { AddScreen } from '@/features/add/AddScreen';
import { RequirePlan } from '@/features/subscription/RequirePlan';

/** Route for the center "+" in the tab bar: the single place anything is added from. Needs a plan. */
export default function AddRoute() {
  return (
    <RequirePlan>
      <AddScreen />
    </RequirePlan>
  );
}
