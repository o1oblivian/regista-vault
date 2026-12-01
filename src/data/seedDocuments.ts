import type { DocumentKind } from '@/types/asset';

export interface SeedDocument {
  id: string;
  assetId: string;
  kind: DocumentKind;
  title: string;
  /** Bundled image, from `require`. */
  source: number;
}

/** Four sample vault documents, rendered as high-contrast previews and linked to the sample items. */
export const SEED_DOCUMENTS: readonly SeedDocument[] = [
  {
    id: 'seed-doc-rolex-invoice',
    assetId: 'seed-rolex-submariner',
    kind: 'receipt',
    title: 'Rolex Submariner: purchase invoice',
    source: require('../../assets/seed/rolex-invoice.png'),
  },
  {
    id: 'seed-doc-leica-warranty',
    assetId: 'seed-leica-m11',
    kind: 'warranty',
    title: 'Leica M11: international warranty card',
    source: require('../../assets/seed/leica-warranty.png'),
  },
  {
    id: 'seed-doc-lg-invoice',
    assetId: 'seed-lg-g3-oled',
    kind: 'receipt',
    title: 'LG C3 OLED: tax invoice',
    source: require('../../assets/seed/lg-invoice.png'),
  },
  {
    id: 'seed-doc-hermes-invoice',
    assetId: 'seed-hermes-birkin',
    kind: 'receipt',
    title: 'Hermès Birkin: boutique receipt and provenance',
    source: require('../../assets/seed/hermes-invoice.png'),
  },
];
