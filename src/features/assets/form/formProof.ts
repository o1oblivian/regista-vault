import type { Asset, VaultDocument } from '@/types/asset';

import { computeProofScore, type ProofScore } from '../logic/proofScore';
import type { AssetFormValues } from './formValues';

/**
 * How well documented the item would be if saved right now. Lets the add form show the record getting
 * stronger as each field is filled, using exactly the same scoring as the item screen.
 */
export function computeFormProof(values: AssetFormValues): ProofScore {
  const asset: Asset = {
    id: 'draft',
    name: values.name,
    brand: values.brand,
    modelNumber: values.modelNumber,
    // The score does not read the category. An unchosen one still needs a valid id for the shape.
    category: values.category === '' ? 'tech' : values.category,
    serialNumber: values.serialNumber.trim() || undefined,
    purchasePrice: 0,
    currency: 'AUD',
    purchaseDate: values.purchaseDate,
    warrantyEndDate: values.warrantyEndDate,
    warrantyProvider: values.warrantyProvider.trim() || undefined,
    photoUrl: values.photoUri,
    receiptUrl: values.receiptUri || undefined,
    location: values.location,
    status: 'unverified',
    specs: {},
  };

  // A warranty card captured in the form is saved to the Vault as a warranty document.
  const documents: VaultDocument[] = values.warrantyCardUri
    ? [{ id: 'draft-warranty', kind: 'warranty', title: 'Warranty card', fileUri: values.warrantyCardUri, createdAt: 0 }]
    : [];

  return computeProofScore(asset, documents);
}
