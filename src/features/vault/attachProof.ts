import type { SQLiteDatabase } from 'expo-sqlite';
import { Alert } from 'react-native';

import { createDocument } from '@/db/repositories/documents';
import { acquireImage } from '@/features/media/acquireImage';
import { haptics } from '@/lib/haptics';
import type { Asset, DocumentKind } from '@/types/asset';

/** The kinds that can be captured straight onto an item. */
export type AttachableKind = Extract<DocumentKind, 'receipt' | 'warranty' | 'other'>;

const TITLE_SUFFIX: Record<AttachableKind, string> = {
  receipt: 'receipt',
  warranty: 'warranty card',
  other: 'document',
};

const PICKER_TITLE: Record<AttachableKind, string> = {
  receipt: 'Receipt or invoice',
  warranty: 'Warranty card',
  other: 'Document',
};

/**
 * Lets the user take a photo or pick one from the gallery, copies it into permanent app storage,
 * records it in the Vault linked to `asset`, and re-derives the asset's proof status (verified once a
 * receipt and a warranty card are both on file). Resolves true when a document was saved.
 */
export async function attachImageToAsset(
  db: SQLiteDatabase,
  asset: Pick<Asset, 'id' | 'name'>,
  kind: AttachableKind
): Promise<boolean> {
  const image = await acquireImage(PICKER_TITLE[kind], { quality: 0.9 });
  if (!image) return false;

  try {
    await createDocument(db, {
      assetId: asset.id,
      kind,
      title: `${asset.name} ${TITLE_SUFFIX[kind]}`,
      fileUri: image.uri,
      mimeType: image.mimeType,
      sizeBytes: image.sizeBytes,
    });
    haptics.success();
    return true;
  } catch (error) {
    haptics.error();
    Alert.alert('Could not save document', error instanceof Error ? error.message : String(error));
    return false;
  }
}

/** Asks which kind of document is being added, resolving null when the user cancels. */
export function chooseDocumentKind(): Promise<Extract<AttachableKind, 'warranty' | 'other'> | null> {
  return new Promise((resolve) => {
    Alert.alert(
      'Add document',
      'What are you adding?',
      [
        { text: 'Warranty card', onPress: () => resolve('warranty') },
        { text: 'Manual or other', onPress: () => resolve('other') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) }
    );
  });
}

/** Asks which proof is being scanned, resolving null when the user cancels. */
export function chooseProofKind(assetName: string): Promise<Extract<AttachableKind, 'receipt' | 'warranty'> | null> {
  return new Promise((resolve) => {
    Alert.alert(
      'Scan proof',
      `What are you attaching to ${assetName}?`,
      [
        { text: 'Receipt or invoice', onPress: () => resolve('receipt') },
        { text: 'Warranty card', onPress: () => resolve('warranty') },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
      ],
      { cancelable: true, onDismiss: () => resolve(null) }
    );
  });
}
