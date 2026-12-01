import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/themed-view';
import { createAsset } from '@/db/repositories/assets';
import { AssetForm } from '@/features/assets/form/AssetForm';
import { emptyFormValues, type AssetFormValues } from '@/features/assets/form/formValues';
import { applyDraft, type AddDraft } from '@/features/add/draft';
import { applyRegistryType } from '@/features/registry/applyType';
import { findType } from '@/features/registry/registry';
import type { NewAssetInput } from '@/types/asset';

type NewAssetParams = AddDraft & {
  serialNumber?: string;
  receiptUri?: string;
  warrantyCardUri?: string;
  /** Registry type id, when a type of item was chosen on the Add screen. */
  type?: string;
};

/** Starts the form blank, from a registry type, or from a product chosen on the Add screen. */
function buildInitialValues({ serialNumber, receiptUri, warrantyCardUri, type, ...draft }: NewAssetParams): AssetFormValues {
  const base = emptyFormValues();
  const registered = findType(type);
  const start = applyDraft(registered ? applyRegistryType(base, registered) : base, draft);
  return {
    ...start,
    serialNumber: serialNumber ?? start.serialNumber,
    receiptUri: receiptUri ?? start.receiptUri,
    warrantyCardUri: warrantyCardUri ?? start.warrantyCardUri,
  };
}

export default function NewAssetScreen() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<NewAssetParams>();
  const [initialValues] = useState(() => buildInitialValues(params));

  const handleSubmit = async (input: NewAssetInput) => {
    const id = await createAsset(db, input);
    // Not an empty page: go straight to attaching proof and setting up servicing for the new item.
    router.replace({ pathname: '/asset/setup/[id]', params: { id } });
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          title: findType(params.type)?.label ? `Add ${findType(params.type)?.label}` : 'Add item',
          headerBackVisible: false,
          headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} />,
        }}
      />
      <AssetForm initialValues={initialValues} submitLabel="Save to Regista" showReceipt onSubmit={handleSubmit} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
