import { STARTER_ITEM_LIMIT } from '@/domain/subscription/tiers';

import type { LegalSection } from './LegalDocument';

/** When the policy last changed. Update it with the sentences, here and on the public page. */
export const PRIVACY_UPDATED = '19 December 2026';

export const PRIVACY_LEDE = 'Your gear, on record. The record lives on your phone.';

export const PRIVACY_FOOTER = `Regista · Last updated ${PRIVACY_UPDATED}`;

/** The privacy policy shown in the app. `public/privacy.html` carries the same sentences for the store listings. */
export const PRIVACY_SECTIONS: readonly LegalSection[] = [
  {
    title: 'Offline first',
    body: `Regista is an offline-first app. Your items, the prices you enter, service logs and the files you keep are stored on your phone, in a local database and in the app’s own document folder. The app does not wait on a network to record an item. Your first ${STARTER_ITEM_LIMIT} items need no account. A plan, which lifts that limit, belongs to an account, so an account is needed only from the next item on.`,
  },
  {
    title: 'What stays on your phone',
    body: 'Your collection, and your photos, receipts, warranty cards, insurance papers and manuals, are kept on the phone. None of what is listed in the next section happens unless you use that feature.',
  },
  {
    title: 'What can leave your phone',
    points: [
      'Your account. If you create one, your name, your email address and the password you choose are handled by Supabase, our sign-in service. You sign in with an email address and a password only. Regista does not use Apple, Google or any other sign-in provider.',
      'A household or crew. If you link to one, your items, service logs, photos, receipts and documents are copied to that shared space, and every account linked to it can see them.',
      'Backup. If you are signed in and back up, a copy of your records is stored in a private cloud folder that only your account can reach. Each item’s photos, receipts, warranty cards, insurance papers and manuals are included. Photos and other images are compressed before they are stored.',
      'Support messages. If you write to support, we store your message, the email you gave to reply to, your app version, platform, OS version and account ID. Resend delivers that message to our inbox. We keep it so we can reply.',
      'Product search. What you type in a product search, a barcode, or a product name and model read from a label you scan, is sent to search-suggestion services (Google and Amazon), to Wikipedia and Wikimedia Commons, and to product databases (Open Products Facts, Open Food Facts, UPCitemdb and Icecat) so the app can suggest a name and a photo. When you confirm a product, its name is also sent to DuckDuckGo image search to find a picture of it, and the picture is then fetched from the website that hosts it. If Regista has a server set up, it may make these requests for you. They carry the product name, model or barcode, not your collection. The text on a label is read on your phone and is not uploaded; only the product name and model it names are used in those requests.',
      'Recall watch. The app downloads public product-safety recall lists from government agencies and compares them with your items on the phone. Your items are not sent.',
      'Subscriptions. A purchase is billed by Apple or Google. RevenueCat records which plan the store says you hold. Regista never receives your card number.',
      'Exchange rates. When you are online the app asks a public service for currency rates. That request does not include your items.',
      'Viewing a PDF. The viewer loads a standard PDF library from a public content network. Your file stays on the phone.',
      'Reading a plate. The first time you read a printed plate, the reader downloads its text engine and language data from a public content network. The photo is read on the phone and is not uploaded.',
      'Things you start. A records pack, a spreadsheet or a listing goes only where you send it, through the share sheet or the marketplace you open. A resale search opens a marketplace in your browser with the item’s name.',
      'Anonymous open count. Once a day while online, the app sends a random install id created on this phone, the platform (iOS, Android or web) and the app version to our database, so we can see how many phones open Regista. It does not include your email, your name, your items or your photos. Uninstalling the app removes that id from the phone; a new install gets a new id.',
    ],
  },
  {
    title: 'What we do not do',
    body: 'Regista does not sell personal data, does not show advertising, and does not use advertising trackers or data brokers. The only usage signal we collect is the anonymous open count described above. Your photos and your collection are not sent to a data broker.',
  },
  {
    title: 'Deleting your data',
    body: 'Delete an item from its own screen and it goes to the Bin; Delete forever there removes it, with its receipts and service logs, from the phone. In Settings, Delete my account removes your account, your cloud backup and, if you own a household or crew, the shared records that belong to it. A household you only joined keeps the items other people added. What is still on this phone is kept. A support message already sent is kept so we can reply, without your account attached. Uninstalling Regista removes everything stored on the phone.',
  },
  {
    title: 'Questions',
    body: 'For anything about your privacy, use Contact support in Settings.',
  },
];
