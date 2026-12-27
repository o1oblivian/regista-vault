import { useRef, useState } from 'react';

import { confidentCategory } from '@/features/assets/categorySuggestions';
import type { AssetFormState } from '@/features/assets/form/useAssetForm';
import { DEFAULT_LOCATIONS } from '@/features/catalog/logic/defaultLocations';
import { searchProducts } from '@/features/catalog/online/products';
import type { AssetCategory } from '@/types/asset';

import { guardBrand } from '../autofill/fieldGuards';
import type { ItemFacts } from '../autofill/itemFacts';
import { extractFromImage } from '../extract/extractFromImage';
import { labelImage } from './labelImage';
import { ocrHint } from './photoStatus';
import { pickSuggestedName, productQuery, queryFromName } from './productName';
import { suggestCategory } from './suggestCategory';

export interface PhotoAssist {
  /** True while a photo is being labelled or a lookup is in flight. Never blocks the next step. */
  reading: boolean;
  /** Set when the category was filled in for them. Null once they pick one themselves. */
  categoryNote: string | null;
  /** True once the owner tapped a category themselves, so automatic choices must leave it alone. */
  categoryLocked: boolean;
  /** Set when the name was filled in, or while a lookup is still running. */
  nameNote: string | null;
  /** True once a lookup filled the name and the owner has not typed over it. */
  nameSuggested: boolean;
  /** Whether the owner explicitly typed a custom name, locking it against automatic replacement. */
  nameLocked: boolean;
  /** A short line when the photo itself contained a brand, model or serial. */
  ocrNote: string | null;
  readPhoto: (uri: string) => void;
  /** The owner typed a name, so a lookup must not replace it. The words can still suggest a category. */
  lockName: () => void;
  suggestFromName: (name: string) => void;
  /** Fills in a category the category step found clear, unless the owner has already chosen one themselves. */
  adoptCategory: (category: AssetCategory) => void;
  /** The owner tapped a category, so nothing automatic may change it. */
  lockCategory: () => void;
}

/**
 * Photo help for the add flow. Labelling and the product lookup run after the photo is stored, and every failure
 * ends in "leave the form as it is". A name the owner has typed is never overwritten.
 */
export function usePhotoAssist(
  form: Pick<AssetFormState, 'setValue' | 'current'>,
  allowed: readonly AssetCategory[],
  fillFacts: (facts: ItemFacts) => void
): PhotoAssist {
  const nameLocked = useRef(false);
  const [nameLockedState, setNameLockedState] = useState(false);
  const categoryLocked = useRef(false);
  const generation = useRef(0);
  const [reading, setReading] = useState(false);
  const [categoryNote, setCategoryNote] = useState<string | null>(null);
  const [categoryLockedState, setCategoryLockedState] = useState(false);
  const [nameSuggested, setNameSuggested] = useState(false);
  const [ocrNote, setOcrNote] = useState<string | null>(null);

  const applyCategory = (category: AssetCategory, source: 'photo' | 'name' | 'details') => {
    if (categoryLocked.current) return;
    if (form.current().location.trim() === '') form.setValue('location', DEFAULT_LOCATIONS[category]);
    form.setValue('category', category);
    setCategoryNote(`Suggested from the ${source}. Tap another if it is wrong.`);
  };

  const lockName = () => {
    nameLocked.current = true;
    setNameLockedState(true);
    setNameSuggested(false);
  };

  const lockCategory = () => {
    categoryLocked.current = true;
    setCategoryLockedState(true);
    setCategoryNote(null);
  };

  const suggestFromName = (name: string) => {
    // The brand and model typed so far count with the name; only a clear answer is filled in.
    const current = form.current();
    const found = confidentCategory(
      { name, brand: current.brand, modelNumber: current.modelNumber, itemType: current.itemType },
      allowed
    );
    if (found) applyCategory(found.category, 'name');
  };

  const adoptCategory = (category: AssetCategory) => applyCategory(category, 'details');

  const readPhoto = (uri: string) => {
    const id = ++generation.current;
    if (uri.trim() === '') return;
    setOcrNote(null);
    setReading(true);
    void (async () => {
      try {
        const [labels, outcome] = await Promise.all([labelImage(uri), extractFromImage(uri, 'label')]);
        if (generation.current !== id) return;
        // A serial number is taken only from a photo of the plate, on Step 5.
        const fields = outcome.status === 'found' ? { ...outcome.fields, serialNumber: undefined } : null;
        setOcrNote(ocrHint(fields));
        const read = form.current();
        if (fields) fillFacts({ modelNumber: fields.modelNumber, brand: guardBrand(fields.brand) });
        if (fields?.price && read.purchasePrice.trim() === '') form.setValue('purchasePrice', String(fields.price));
        const readText = fields ? [fields.brand, fields.modelNumber, fields.merchant].filter(Boolean).join(' ') : '';
        const fromPhoto = suggestCategory(`${labels.join(' ')} ${readText}`, allowed);
        if (fromPhoto) applyCategory(fromPhoto, 'photo');

        const query = productQuery(fields, labels) ?? queryFromName(form.current().name);
        if (!query) return;
        const results = await searchProducts(query).catch(() => []);
        if (generation.current !== id) return;
        const title = pickSuggestedName(results);
        const current = form.current();
        if (title && !nameLockedState && current.name.trim() === '') {
          form.setValue('name', title);
          setNameSuggested(true);
        }
        const top = results[0];
        if (!top) return;
        // The first search result may be another product, so its brand and model are not put on this one.
        if (!fromPhoto) {
          const fromListing = suggestCategory(`${top.categoryPath} ${top.title}`, allowed);
          if (fromListing) applyCategory(fromListing, 'photo');
        }
      } finally {
        if (generation.current === id) setReading(false);
      }
    })();
  };

  const nameNote = nameSuggested
    ? 'Suggested name. Change it if it is wrong.'
    : reading
      ? 'Checking the photo for a name. You can keep going.'
      : null;

  return {
    reading,
    categoryNote,
    categoryLocked: categoryLockedState,
    nameNote,
    nameSuggested,
    nameLocked: nameLockedState,
    ocrNote,
    readPhoto,
    lockName,
    suggestFromName,
    adoptCategory,
    lockCategory,
  };
}
