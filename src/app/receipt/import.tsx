import { Stack, router } from 'expo-router';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/ThemedView';
import { ReceiptImportScreen } from '@/features/receipts/ReceiptImportScreen';

/** A receipt photo or PDF becomes an item, with the store, date and total filled in when they can be read. */
export default function ReceiptImportRoute() {
  return (
    <ThemedView style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: 'Add from a receipt',
          headerBackVisible: false,
          headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} />,
        }}
      />
      <ReceiptImportScreen />
    </ThemedView>
  );
}
