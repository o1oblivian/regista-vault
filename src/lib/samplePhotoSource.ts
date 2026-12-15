import { samplePhotoKey } from './samplePhotoUri';

/**
 * The studio photographs of the sample items, four of each. Metro needs every `require` spelled out, so the list is
 * written by hand. `domain/assets/sampleItems` names the same pictures through `samplePhotoUri`.
 */
const BUNDLED: Readonly<Record<string, number>> = {
  'drill-1': require('../../assets/samples/drill-1.jpg') as number,
  'drill-2': require('../../assets/samples/drill-2.jpg') as number,
  'drill-3': require('../../assets/samples/drill-3.jpg') as number,
  'drill-4': require('../../assets/samples/drill-4.jpg') as number,
  'headphones-1': require('../../assets/samples/headphones-1.jpg') as number,
  'headphones-2': require('../../assets/samples/headphones-2.jpg') as number,
  'headphones-3': require('../../assets/samples/headphones-3.jpg') as number,
  'headphones-4': require('../../assets/samples/headphones-4.jpg') as number,
  'tv-1': require('../../assets/samples/tv-1.jpg') as number,
  'tv-2': require('../../assets/samples/tv-2.jpg') as number,
  'tv-3': require('../../assets/samples/tv-3.jpg') as number,
  'tv-4': require('../../assets/samples/tv-4.jpg') as number,
  'coffee-1': require('../../assets/samples/coffee-1.jpg') as number,
  'coffee-2': require('../../assets/samples/coffee-2.jpg') as number,
  'coffee-3': require('../../assets/samples/coffee-3.jpg') as number,
  'coffee-4': require('../../assets/samples/coffee-4.jpg') as number,
};

/** The bundled picture a stored photo address stands for, or null when it is an ordinary photo address. */
export function bundledSamplePhoto(uri: string | undefined): number | null {
  const key = samplePhotoKey(uri);
  return key === null ? null : (BUNDLED[key] ?? null);
}
