export interface WelcomeStep {
  id: 'scan' | 'total' | 'packs';
  title: string;
  body: string;
}

/**
 * The tour shown once, before the sign-in screen. Three slides, each something the app does today: it fills an item
 * in from a scan, it adds the items up, and it keeps the proof ready for a claim or a tax return. Nothing here
 * needs an account, so none of it mentions the cloud.
 */
export const WELCOME_STEPS: readonly WelcomeStep[] = [
  {
    id: 'scan',
    title: 'Scan it. Regista fills it in.',
    body: 'Point the camera at a barcode, QR code or serial plate, or search online, and the item fills itself in. Add the receipt and the warranty card from your camera too.',
  },
  {
    id: 'total',
    title: 'Everything you own, with one total',
    body: 'Your Personal, Work and School things sit in one list. Cost basis on the home screen is those prices added up, based on recorded purchase cost, in your currency. It is the cost you recorded, not a market value.',
  },
  {
    id: 'packs',
    title: 'Proof, ready when you need it',
    body: 'Warranty countdowns and Recall Watch warn you early. When a claim or tax time comes, export a PDF or CSV pack with the receipts for your insurer or accountant.',
  },
];
