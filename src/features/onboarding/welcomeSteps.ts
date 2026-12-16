export interface WelcomeStep {
  id: 'scan' | 'total' | 'packs';
  title: string;
  body: string;
}

/**
 * The tour shown once, before the sign-in screen. Three slides: a receipt can start an item, the home total is
 * purchase cost, and a record pack is ready for an insurer or a buyer. A backup is named as something a free
 * account can do. Nothing here says the items are already in the cloud.
 */
export const WELCOME_STEPS: readonly WelcomeStep[] = [
  {
    id: 'scan',
    title: 'The receipt writes the item.',
    body: 'Photograph a receipt, or choose the photo or PDF. The store, the date and the total fill in when they can be read. A barcode, QR code or serial plate fills the item in too.',
  },
  {
    id: 'total',
    title: 'Everything you own, with one total',
    body: 'Your Personal, Work and School things sit in one list. Cost basis on the home screen is those prices added up, based on recorded purchase cost, in your currency. It is the cost you recorded, not a market value.',
  },
  {
    id: 'packs',
    title: 'Hand it over in one tap.',
    body: 'A record pack for an insurer or a buyer: the photos, the receipt and the service history. A free account can keep a backup of those photos and papers. Warranty countdowns and Recall Watch warn you early.',
  },
];
