import * as Print from 'expo-print';

import { withTimeout } from '@/lib/with-timeout';
import type { Asset, MaintenanceRecord, VaultDocument } from '@/types/asset';

import { gatherAttachments, plateImageSource } from './dossier/attachments';
import { buildVerifyUrl } from './dossier/format';
import { sha256OfText } from './dossier/hashing';
import { buildHtml } from './dossier/html';
import { ShareUnavailableError, shareFile } from './shareFile';
import type { DossierResult } from './dossier/types';

export { buildVerifyUrl } from './dossier/format';
export type { DossierResult } from './dossier/types';

/** A4 in CSS pixels at 72 PPI, the unit `expo-print` uses. */
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

/**
 * Builds the Insurance Dossier for one asset and writes it to a PDF in the cache directory.
 * Hashes every attached file, embeds the asset photo, and returns the file with its verification hash.
 */
export async function generateAssetDossierPDF(
  asset: Asset,
  maintenance: readonly MaintenanceRecord[],
  documents: readonly VaultDocument[]
): Promise<DossierResult> {
  const generatedAt = new Date();
  const attachments = await gatherAttachments(asset, documents);

  const verificationHash = await sha256OfText(
    JSON.stringify({
      generatedAt: generatedAt.toISOString(),
      asset: {
        id: asset.id,
        name: asset.name,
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

  const html = buildHtml({
    asset,
    maintenance,
    attachments,
    plateImage: await plateImageSource(asset.photoUrl),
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
  onGenerated?: (result: DossierResult) => Promise<void>
): Promise<DossierResult> {
  const result = await generateAssetDossierPDF(asset, maintenance, documents);
  await onGenerated?.(result);
  try {
    await shareFile({
      uri: result.uri,
      fileName: `${asset.name}-insurance-dossier.pdf`,
      mimeType: 'application/pdf',
      uti: 'com.adobe.pdf',
      dialogTitle: `${asset.name} Insurance Dossier`,
    });
  } catch (error) {
    if (!(error instanceof ShareUnavailableError)) throw error;
    await Print.printAsync({ uri: result.uri });
  }
  return result;
}
