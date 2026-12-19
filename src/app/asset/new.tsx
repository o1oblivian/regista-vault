import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { HeaderTextButton } from '@/components/HeaderTextButton';
import { ThemedView } from '@/components/ThemedView';
import { useBusinessProfile, useStarterItemCount } from '@/db/hooks';
import { createAsset } from '@/db/repositories/assets';
import { AssetWizard } from '@/features/assets/form/AssetWizard';
import { buildInitialValues, type NewAssetParams } from '@/features/assets/form/newItemValues';
import { findType } from '@/features/registry/registry';
import { PlanNeededNotice } from '@/features/subscription/components/PlanNeededNotice';
import { approachingAllowance } from '@/features/subscription/planGate';
import { useAddGate } from '@/features/subscription/useAddGate';
import { useEffectiveTierId, useLedger } from '@/features/subscription/usePlan';
import type { NewAssetInput } from '@/types/asset';

function firstParam(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const text = raw?.trim() ?? '';
  return text === '' ? undefined : text;
}

/**
 * The item form, however it was reached (the Add screen, a scan, or a type shortcut). Anyone can fill it in. The
 * note above it shows the free allowance running down, a Commercial setup without a Commercial plan, or the hard
 * limit once saving needs a plan. Saving then asks for a plan, and the form stays as it is.
 */
export default function NewAssetScreen() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<NewAssetParams>();
  const [initialValues] = useState(() => buildInitialValues(params));
  const { gate, askForPlan } = useAddGate();
  const { data: itemCount } = useStarterItemCount();
  const tierId = useEffectiveTierId();
  const ledger = useLedger();
  const profile = useBusinessProfile();
  const commercialIntent = profile.trade !== null || profile.crew !== null;
  const needsCommercialPlan = commercialIntent && ledger !== 'business' && tierId !== undefined;
  // Saving the last free item makes the count reach the limit before the screen has closed. The note is for the next one.
  const [saved, setSaved] = useState(false);

  /** False stops the save: the plan prompt is up and the form stays open. */
  const beforeSave = () => {
    if (gate !== 'needed') return true;
    askForPlan();
    return false;
  };

  const handleSubmit = async (input: NewAssetInput) => {
    setSaved(true);
    let id: string;
    try {
      id = await createAsset(db, input);
    } catch (error) {
      setSaved(false);
      throw error;
    }
    // Not an empty page: go straight to attaching proof and setting up servicing for the new item.
    router.replace({ pathname: '/asset/setup/[id]', params: { id } });
  };

  const notice =
    !saved && gate === 'needed'
      ? 'needed'
      : !saved && needsCommercialPlan
        ? 'commercial'
        : !saved && gate === 'open' && approachingAllowance(itemCount)
          ? 'approaching'
          : null;

  return (
    <ThemedView style={styles.screen}>
      <Stack.Screen
        options={{
          title: findType(params.type)?.label ? `Add ${findType(params.type)?.label}` : 'Add item',
          headerBackVisible: false,
          headerLeft: () => <HeaderTextButton label="Cancel" onPress={router.back} />,
        }}
      />
      {notice ? <PlanNeededNotice kind={notice} itemCount={itemCount ?? 0} /> : null}
      <AssetWizard
        initialValues={initialValues}
        scanSource={firstParam(params.scanSource)}
        labelText={firstParam(params.labelText)}
        submitLabel="Save to Regista"
        beforeSave={beforeSave}
        onSubmit={handleSubmit}
      />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
