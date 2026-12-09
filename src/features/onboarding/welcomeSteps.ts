export interface WelcomeStep {
  id: 'collection' | 'proof' | 'service' | 'vault' | 'guard' | 'filing';
  title: string;
  body: string;
}

/**
 * The first-run slides. Each one describes something the app does today, in the order a person meets it:
 * the collection, the proof on an item, servicing, the Vault, the protections around it, then how items are filed.
 */
export const WELCOME_STEPS: readonly WelcomeStep[] = [
  {
    id: 'collection',
    title: 'Everything you own, in one place',
    body: 'Add a piece with its photo, what you paid and where you keep it. Cost basis on the home screen is those prices added up, based on recorded purchase cost, in your currency. It is the cost you recorded, not a market value.',
  },
  {
    id: 'proof',
    title: 'The proof stays with the item',
    body: 'Keep the receipt, the serial number and the warranty card on the piece they belong to. Regista shows how complete that record is, and what is still missing.',
  },
  {
    id: 'service',
    title: 'A date for the next service',
    body: 'Say whether an item needs looking after, pick the day from the calendar, and Regista reminds you when that service is due.',
  },
  {
    id: 'vault',
    title: 'Documents behind a lock',
    body: 'Receipts, warranties and insurance sit in the Vault. You can ask for a fingerprint or your face before those documents open.',
  },
  {
    id: 'guard',
    title: 'Protected on this phone',
    body: 'Exporting the collection, or deleting an account, asks for your face, fingerprint or passcode, so someone else holding the phone cannot do it. Recall Watch compares public safety notices on this phone and alerts you when one of your items is recalled. Your items stay on the phone for that check.',
  },
  {
    id: 'filing',
    title: 'Home, or the business',
    body: 'A Residential plan files household gear. A Commercial plan files business gear, with the records pack. The two lists stay separate.',
  },
];
