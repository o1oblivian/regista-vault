import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert } from 'react-native';

import { replaceReceipt } from '@/db/repositories/assets';
import { acquireImage } from '@/features/media/acquireImage';
import { attachImageToAsset } from '@/features/vault/attachProof';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import type { Asset } from '@/types/asset';

import { editItemParams, focusForProofPrompt, type EditFocus } from '../form/editFocus';
import type { ProofItemKey } from '../logic/proofScore';

/** Every way to add evidence to one asset, shared by the Documents section and the proof checklist. */
export function useProofActions(asset: Asset) {
  const db = useSQLiteContext();

  const scanReceipt = async () => {
    const image = await acquireImage('Receipt or invoice', { quality: 0.9 });
    if (!image) return;
    try {
      await replaceReceipt(db, asset.id, image.uri, image.mimeType);
      haptics.success();
    } catch (error) {
      haptics.error();
      Alert.alert('Could not save receipt', errorMessage(error));
    }
  };

  const editDetails = (focus?: EditFocus) =>
    router.push({ pathname: '/asset/edit/[id]', params: editItemParams(asset.id, focus) });

  /** Runs the right capture flow for a checklist item. */
  const complete = async (key: ProofItemKey) => {
    switch (key) {
      case 'receipt':
        return scanReceipt();
      case 'warranty':
        await attachImageToAsset(db, asset, 'warranty');
        return;
      case 'extras':
        await attachImageToAsset(db, asset, 'other');
        return;
      case 'serial':
        return editDetails(focusForProofPrompt('serial'));
      case 'photo':
        return editDetails();
      case 'provider':
        return editDetails(focusForProofPrompt('provider'));
    }
  };

  return { scanReceipt, editDetails, complete };
}
