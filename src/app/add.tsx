import { AddScreen } from '@/features/add/AddScreen';

/**
 * Route for the center "+" in the tab bar: the single place anything is added from. Always open: the free items are
 * counted when an item is saved, not when this screen opens.
 */
export default function AddRoute() {
  return <AddScreen />;
}
