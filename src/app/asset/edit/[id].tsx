import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAsset } from '@/db/hooks';
import { updateAsset } from '@/db/repositories/assets';
import { AssetForm } from '@/features/assets/form/AssetForm';
import { valuesFromAsset } from '@/features/assets/form/formValues';
import type { NewAssetInput } from '@/types/asset';

export default function EditAssetScreen() {
  const db = useSQLiteContext();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: asset, isLoading } = useAsset(id);

  // The edit form has no receipt field, so `receiptUrl` is empty here and `updateAsset` ignores it.
  const handleSubmit = async (input: NewAssetInput) => {
    await updateAsset(db, id, input);
    router.back();
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{ title: 'Edit item', headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} /> }}
      />
      {isLoading ? (
        <ActivityIndicator style={styles.screen} />
      ) : asset ? (
        <AssetForm
          key={asset.id}
          initialValues={valuesFromAsset(asset)}
          submitLabel="Save changes"
          showReceipt={false}
          onSubmit={handleSubmit}
        />
      ) : (
        <ThemedText themeColor="textSecondary" style={styles.message}>
          This item no longer exists.
        </ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  message: { padding: 24, textAlign: 'center' },
});
