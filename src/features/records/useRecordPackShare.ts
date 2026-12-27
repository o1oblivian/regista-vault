import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useAssetDocuments, useAssetMaintenance, useAssetPhotos } from '@/db/hooks';
import { recordIssuedDossier } from '@/db/repositories/dossiers';
import { askForReviewAfterDossier } from '@/features/review/askForReview';
import { errorMessage } from '@/lib/errorMessage';
import { haptics } from '@/lib/haptics';
import { shareAssetDossier } from '@/services/dossier/dossierService';
import type { Asset } from '@/types/asset';

import type { RecordPackAudience } from './recordPackCopy';

/**
 * Shares the record pack that already exists for an item. Nothing here asks for an account or a plan.
 * `ready` is false until the photos, papers and service history have loaded. A successful share may ask for a
 * store rating once, after the share sheet closes.
 */
export function useRecordPackShare(asset: Asset) {
  const db = useSQLiteContext();
  const { data: maintenance } = useAssetMaintenance(asset.id);
  const { data: documents } = useAssetDocuments(asset.id);
  const { data: photos } = useAssetPhotos(asset.id);
  const [busy, setBusy] = useState<RecordPackAudience | null>(null);
  // Guards a second tap in the same frame, before the disabled button has rendered.
  const running = useRef(false);
  const ready = maintenance !== undefined && documents !== undefined && photos !== undefined;

  const share = async (audience: RecordPackAudience): Promise<boolean> => {
    if (!maintenance || !documents || !photos || busy || running.current) return false;
    running.current = true;
    setBusy(audience);
    try {
      const forwarded = await shareAssetDossier(
        asset,
        maintenance,
        documents,
        (result) =>
          recordIssuedDossier(db, {
            id: result.dossierId,
            assetId: asset.id,
            assetName: asset.name,
            verificationHash: result.verificationHash,
            issuedAt: result.issuedAt,
          }),
        photos.map((photo) => photo.uri),
        audience,
        db
      );
      if (!forwarded) return false;
      haptics.success();
      askForReviewAfterDossier(db);
      return true;
    } catch (error) {
      Alert.alert('Could not create the record pack', errorMessage(error));
      return false;
    } finally {
      running.current = false;
      setBusy(null);
    }
  };

  return { ready, busy, share };
}
