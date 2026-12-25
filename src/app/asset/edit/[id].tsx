import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActivityIndicator, Keyboard, StyleSheet } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedText } from '@/components/ThemedText';
import { ThemedView } from '@/components/ThemedView';
import { useAsset, useAssetMaintenance } from '@/db/hooks';
import { updateAsset } from '@/db/repositories/assets';
import { ROUTINE_SERVICE_TITLE } from '@/db/repositories/maintenance';
import { AssetForm } from '@/features/assets/form/AssetForm';
import { parseEditFocus } from '@/features/assets/form/editFocus';
import { valuesFromAsset } from '@/features/assets/form/formValues';
import { keepLast } from '@/features/assets/keepLast';
import { VaultItemGate } from '@/features/vault/components/VaultItemGate';
import type { NewAssetInput } from '@/types/asset';

function EditAssetScreen() {
  const db = useSQLiteContext();
  const { id, focus: focusParam } = useLocalSearchParams<{ id: string; focus?: string | string[] }>();
  const focus = parseEditFocus(focusParam);
  const { data, isLoading } = useAsset(id);
  const { data: records } = useAssetMaintenance(id);
  const asset = keepLast('asset', id, data);
  const routine = records?.find(
    (record) => !record.completedDate && (record.title === ROUTINE_SERVICE_TITLE || record.title === 'Service')
  );
  const close = () => {
    Keyboard.dismiss();
    router.back();
  };

  // The edit form has no receipt field, so `receiptUrl` is empty here and `updateAsset` ignores it.
  const handleSubmit = async (input: NewAssetInput) => {
    await updateAsset(db, id, input);
    close();
  };

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{ title: 'Edit item', headerLeft: () => <HeaderTextButton label="Cancel" onPress={close} /> }}
      />
      {asset && records ? (
        <AssetForm
          key={asset.id}
          initialValues={valuesFromAsset(asset, { date: routine?.dueDate ?? '', time: routine?.dueTime })}
          submitLabel="Save changes"
          showReceipt={false}
          assetId={id}
          focus={focus}
          onSubmit={handleSubmit}
        />
      ) : isLoading || (asset !== undefined && records === undefined) ? (
        <ActivityIndicator style={styles.screen} />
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

/** A Vault item asks for the unlock before any of the screen is built. */
export default function GatedEditAssetScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <VaultItemGate edit subject="asset" id={id}>
      <EditAssetScreen />
    </VaultItemGate>
  );
}
