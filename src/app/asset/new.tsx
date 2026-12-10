import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/themed-view';
import { createAsset } from '@/db/repositories/assets';
import { AssetWizard } from '@/features/assets/form/AssetWizard';
import { buildInitialValues, type NewAssetParams } from '@/features/assets/form/newItemValues';
import { RequirePlan } from '@/features/subscription/RequirePlan';
import { findType } from '@/features/registry/registry';
import type { NewAssetInput } from '@/types/asset';

function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = raw?.trim() ?? '';
  return text === '' ? undefined : text;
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
        labelProblem={firstParam(params.labelProblem)}
        submitLabel="Save to Regista"
        onSubmit={handleSubmit}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
