import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/themed-view';
import { createAsset } from '@/db/repositories/assets';
import { AssetWizard } from '@/features/assets/form/AssetWizard';
import { emptyFormValues, type AssetFormValues } from '@/features/assets/form/formValues';
import { applyDraft, categoryFromDraft, type AddDraft } from '@/features/add/draft';
import { applyRegistryType } from '@/features/registry/applyType';
import { RequirePlan } from '@/features/subscription/RequirePlan';
import { findType } from '@/features/registry/registry';
import type { NewAssetInput } from '@/types/asset';

type NewAssetParams = AddDraft & {
  serialNumber?: string;
  receiptUri?: string;
  warrantyCardUri?: string;
  /** Registry type id, when a type of item was chosen on the Add screen. */
  type?: string;
  /** The raw barcode, QR or label text. The form looks it up after opening. */
  scanSource?: string | string[];
  /** Text read from the product's printed label in the same scan. Looked up together with `scanSource`. */
  labelText?: string | string[];
};

function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = raw?.trim() ?? '';
  return text === '' ? undefined : text;
}

/** Starts the form blank, from a registry type, or from a product chosen on the Add screen. */
function buildInitialValues({
  serialNumber,
  receiptUri,
  warrantyCardUri,
  type,
  scanSource: _scanSource,
  labelText: _labelText,
  ...draft
}: NewAssetParams): AssetFormValues {
  const base = emptyFormValues();
  const registered = findType(type);
  const start = applyDraft(registered ? applyRegistryType(base, registered) : base, draft);
  // A scan or a chosen type can name the category. Otherwise it stays unselected, rather than Tech.
  const pinned = Boolean(registered || categoryFromDraft(draft.category));
  return {
    ...start,
    category: pinned ? start.category : '',
    location: pinned ? start.location : '',
    serialNumber: serialNumber ?? start.serialNumber,
    receiptUri: receiptUri ?? start.receiptUri,
    warrantyCardUri: warrantyCardUri ?? start.warrantyCardUri,
  };
}

/** The item form needs a plan, however it was reached (the Add screen, a scan, or a type shortcut). */
export default function NewAssetRoute() {
  return (
    <RequirePlan>
      <NewAssetScreen />
    </RequirePlan>
  );
}

function NewAssetScreen() {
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
      <AssetWizard
        initialValues={initialValues}
        scanSource={firstParam(params.scanSource)}
        labelText={firstParam(params.labelText)}
        submitLabel="Save to Regista"
        onSubmit={handleSubmit}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
