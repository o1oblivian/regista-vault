import { RESALE_NOTICE } from '@/features/records/disclaimers';

/** The terms shown in the app. The public page uses the same sentences. */
export const TERMS_SECTIONS: readonly { title: string; body: string }[] = [
  {
    title: 'The record',
    body: 'Regista keeps a record of items you enter, on your phone. Prices, dates and descriptions are what you typed. Regista does not check them.',
  },
  {
    title: 'Estimated resale',
    body: RESALE_NOTICE,
  },
  {
    title: 'Listings',
    body: 'Edit and List open only when you choose them. List prepares a listing for the marketplaces shown for your country, such as eBay, Facebook Marketplace, Gumtree, Craigslist, Mercari or Grays, and checks that marketplace’s usual requirements before you can send it. Sending the listing opens the share sheet or that marketplace. Regista does not publish the listing, does not guarantee it will be accepted, and is not a party to any sale.',
  },
  {
    title: 'No liability for the estimate',
    body: 'To the extent the law allows, Regista and its operator are not liable for any loss that follows from relying on an estimated resale value, from a listing, or from a sale or a failed sale. Nothing here limits liability that the law does not allow to be limited.',
  },
];
