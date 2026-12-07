export interface WelcomeStep {
  id: 'collection' | 'proof' | 'service' | 'vault' | 'filing';
  title: string;
  body: string;
}

/**
 * The first-run slides. Each one describes something the app does today, in the order a person meets it:
 * the collection, the proof on an item, servicing, the Vault, then how items are filed.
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
    id: 'filing',
    title: 'Home, or the business',
    body: 'A Residential plan files household gear. A Commercial plan files business gear, with the records pack. The two lists stay separate.',
  },
];
