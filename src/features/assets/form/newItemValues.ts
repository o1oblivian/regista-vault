import { applyDraft, categoryFromDraft, type AddDraft } from '@/features/add/draft';
import { rememberedItemPhoto } from '@/features/add/itemPhoto';
import { guardBrand } from '@/features/capture/autofill/fieldGuards';
import { applyRegistryType } from '@/features/registry/applyType';
import { findType } from '@/features/registry/registry';

import { emptyFormValues, type AssetFormValues } from './formValues';

/** Everything `/asset/new` can be opened with. Route params are strings, or lists of them. */
export type NewAssetParams = AddDraft & {
  serialNumber?: string;
  receiptUri?: string;
  warrantyCardUri?: string;
  /** Registry type id, when a type of item was chosen on the Add screen. */
  type?: string;
  /** The raw barcode, QR or label text. The form looks it up after opening. */
  scanSource?: string | string[];
  /** Text read from the product's printed label in the same scan. Looked up together with `scanSource`. */
  labelText?: string | string[];
  /** Why the label gave nothing usable, when it did not. Shown on the first step so a blank name is explained. */
  labelProblem?: string | string[];
  /** Short id for a cropped photo kept in memory. The file address itself is not put in the route. */
  photoRef?: string | string[];
  /** The main item a new accessory is being added for, from its detail page or the post-save accessory card. */
  parentAssetId?: string | string[];
};

/** Starts the form blank, from a registry type, or from a product chosen on the Add screen or a scan. */
export function buildInitialValues({
  serialNumber,
  receiptUri,
  warrantyCardUri,
  type,
  scanSource: _scanSource,
  labelText: _labelText,
  labelProblem: _labelProblem,
  photoRef,
  parentAssetId,
  ...draft
}: NewAssetParams): AssetFormValues {
  const base = emptyFormValues();
  const registered = findType(type);
  const ref = Array.isArray(photoRef) ? photoRef[0] : photoRef;
  const kept = rememberedItemPhoto(ref?.trim());
  const start = applyDraft(registered ? applyRegistryType(base, registered) : base, {
    ...draft,
    brand: guardBrand(draft.brand),
    photo: kept ?? draft.photo,
  });
  // A scan or a chosen type can name the category. Otherwise it stays unselected, rather than Tech.
  const pinned = Boolean(registered || categoryFromDraft(draft.category));
  const linkedParent = Array.isArray(parentAssetId) ? parentAssetId[0] : parentAssetId;
  return {
    ...start,
    category: pinned ? start.category : '',
    parentAssetId: linkedParent?.trim() ?? '',
    location: pinned ? start.location : '',
    serialNumber: serialNumber ?? start.serialNumber,
    receiptUri: receiptUri ?? start.receiptUri,
    warrantyCardUri: warrantyCardUri ?? start.warrantyCardUri,
  };
}
