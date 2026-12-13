import { useEffect, useMemo, useState } from 'react';

import { inferSpec } from '@/features/catalog/logic/specHeuristics';
import { findProductPhotoOnline } from '@/features/catalog/online/products';
import { productPhotoQuery } from '@/services/productCatalogSearch';
import type { AssetCategory } from '@/types/asset';

import type { GuidedParams } from './guidedParams';
import { choosePhoto } from './photoChoice';

/**
 * The picture shown for the product being added.
 * The photo is the search result's own when it has one. Otherwise one lookup by brand and model finds a picture whose
 * title is about this product and that has been fetched and checked. A picture that will not load is dropped. When
 * nothing is left, the stand-in for the chosen category is shown with a label, so the card is never blank or wrong.
 */
export function useGuidedPhoto(params: GuidedParams, category: AssetCategory) {
  const resultPhoto = params.photoIsStandIn === '1' ? undefined : params.photo;
  const [failedPhotos, setFailedPhotos] = useState<readonly string[]>([]);
  const resultPhotoWorks = Boolean(resultPhoto) && !failedPhotos.includes(resultPhoto as string);
  const photoQuery = productPhotoQuery(params.name ?? '', params.brand, params.modelNumber);
  const [foundPhoto, setFoundPhoto] = useState('');
  useEffect(() => {
    if (resultPhotoWorks || photoQuery === '') return undefined;
    let current = true;
    void findProductPhotoOnline(photoQuery).then((uri) => {
      if (current && uri) setFoundPhoto(uri);
    });
    return () => {
      current = false;
    };
  }, [resultPhotoWorks, photoQuery]);
  const standIn = useMemo(() => inferSpec(params.name ?? '', category).spec.imageUrl || undefined, [params.name, category]);
  const chosenPhoto = choosePhoto({ own: [foundPhoto, resultPhoto], standIn, failed: failedPhotos });
  return {
    photo: chosenPhoto?.uri,
    photoIsStandIn: chosenPhoto?.isStandIn ?? false,
    /** Drops a picture that would not load, so the next choice is shown. */
    markPhotoFailed: (uri: string) => setFailedPhotos((earlier) => (earlier.includes(uri) ? earlier : [...earlier, uri])),
  };
}
