import * as Print from 'expo-print';

import { rightsNoteFor } from '@/features/claims/consumerRights';
import { claimValuesOf } from '@/features/claims/valuation';
import { toIsoDate } from '@/lib/dates';
import { withTimeout } from '@/lib/with-timeout';
import type { Asset, MaintenanceRecord, VaultDocument } from '@/types/asset';

import { gatherAttachments, plateImageSource } from './dossier/attachments';
import { buildVerifyUrl } from './dossier/format';
import { fingerprintFile, sha256OfText } from './dossier/hashing';
import { buildHtml } from './dossier/html';
import { sharePdf } from './shareFile';
import type { DossierResult } from './dossier/types';

export { buildVerifyUrl } from './dossier/format';
export type { DossierResult } from './dossier/types';

/** A4 in CSS pixels at 72 PPI, the unit `expo-print` uses. */
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

/** Photos after the cover that fit on the page. More are kept in the app, not printed. */
export const MAX_EXTRA_PHOTOS = 6;

/**
 * Builds the Insurance Dossier for one asset and writes it to a PDF in the cache directory.
 * Hashes every attached file and extra photo, embeds the photos, and returns the file with its verification hash.
 * The hash covers the value figures (and whether each is the owner's or an estimate) as well as the records.
 */
export async function generateAssetDossierPDF(
  asset: Asset,
  maintenance: readonly MaintenanceRecord[],
  documents: readonly VaultDocument[],
  /** `file://` URIs of the item's extra photos, in order. The cover photo is the asset's own. */
  extraPhotoUris: readonly string[] = []
): Promise<DossierResult> {
  const generatedAt = new Date();
  const attachments = await gatherAttachments(asset, documents);
  const photoUris = extraPhotoUris.slice(0, MAX_EXTRA_PHOTOS);
  const photoFingerprints = await Promise.all(photoUris.map((uri) => fingerprintFile(uri)));
  const values = claimValuesOf(asset, toIsoDate(generatedAt));
  const rights = rightsNoteFor(values.currency);

  const verificationHash = await sha256OfText(
    JSON.stringify({
      generatedAt: generatedAt.toISOString(),
      asset: {
        id: asset.id,
        name: asset.name,
        secondName: asset.secondName ?? null,
        brand: asset.brand,
        modelNumber: asset.modelNumber,
        serialNumber: asset.serialNumber ?? null,
        category: asset.category,
        purchaseDate: asset.purchaseDate,
        purchasePrice: asset.originalPrice ?? asset.purchasePrice,
        currency: asset.originalCurrency ?? asset.currency,
        warrantyEndDate: asset.warrantyEndDate,
        store: asset.store ?? null,
      },
      value: {
        replacement: values.replacement,
        replacementSource: values.replacementSource,
        actualCashValue: values.acv,
        actualCashValueSource: values.acvSource,
      },
      photos: photoFingerprints,
      attachments: attachments.map(({ kind, title, filedOn, fingerprint }) => ({ kind, title, filedOn, fingerprint })),
      maintenance: maintenance.map(({ id, title, dueDate, completedDate, cost }) => ({
        id,
        title,
        dueDate,
        completedDate: completedDate ?? null,
        cost: cost ?? null,
      })),
    })
  );
  const dossierId = `GOS-${verificationHash.slice(0, 10)}`;
  const verifyUrl = buildVerifyUrl(dossierId, verificationHash);

  const extraPhotos: string[] = [];
  for (const uri of photoUris) {
    const embedded = await plateImageSource(uri);
    if (embedded) extraPhotos.push(embedded);
  }

  const html = buildHtml({
    asset,
    maintenance,
    attachments,
    plateImage: await plateImageSource(asset.photoUrl),
    extraPhotos,
    values,
    rights,
    generatedAt,
    dossierId,
    verificationHash,
    verifyUrl,
  });

  const { uri } = await withTimeout(
    () => Print.printToFileAsync({ html, width: PAGE_WIDTH, height: PAGE_HEIGHT }),
    'dossier.render'
  );
  return { uri, verificationHash, dossierId, verifyUrl, issuedAt: generatedAt.getTime() };
}

/** Generates the dossier and opens the native share sheet so it can be saved, printed or sent. */
export async function shareAssetDossier(
  asset: Asset,
  maintenance: readonly MaintenanceRecord[],
  documents: readonly VaultDocument[],
  /** Runs once the PDF exists and before the share sheet opens, for example to record the issued dossier. */
  onGenerated?: (result: DossierResult) => Promise<void>,
  extraPhotoUris: readonly string[] = []
): Promise<DossierResult> {
  const result = await generateAssetDossierPDF(asset, maintenance, documents, extraPhotoUris);
  await onGenerated?.(result);
  await sharePdf({
    uri: result.uri,
    fileName: `${asset.name}-insurance-dossier.pdf`,
    mimeType: 'application/pdf',
    uti: 'com.adobe.pdf',
    dialogTitle: `${asset.name} Insurance Dossier`,
  });
  return result;
}
