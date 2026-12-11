import { RECORD_CLASS_LABELS } from '@/features/records/recordClass';
import { regionLabel, taxBlurb, taxRegionFor, taxTitle } from '@/features/tax/taxRegions';

import type { InfoContent } from './components/InfoButton';

/** Shops and sites a receipt in that country is likely to name. The popup uses the currency's country. */
const SELLERS: Record<string, { stores: string; sites: string }> = {
  AUD: { stores: 'JB Hi-Fi, Bunnings', sites: 'amazon.com.au, apple.com/au' },
  NZD: { stores: 'Noel Leeming, The Warehouse', sites: 'mightyape.co.nz, apple.com/nz' },
  USD: { stores: 'Best Buy, Target', sites: 'amazon.com, apple.com' },
  CAD: { stores: 'Best Buy, Canadian Tire', sites: 'amazon.ca, apple.com/ca' },
  GBP: { stores: 'Currys, John Lewis', sites: 'amazon.co.uk, apple.com/uk' },
  EUR: { stores: 'MediaMarkt, Fnac', sites: 'amazon.de, apple.com' },
  CHF: { stores: 'Manor, MediaMarkt', sites: 'galaxus.ch, digitec.ch' },
  INR: { stores: 'Croma, Reliance Digital', sites: 'amazon.in, flipkart.com' },
  SGD: { stores: 'Courts, Challenger', sites: 'lazada.sg, shopee.sg' },
  HKD: { stores: 'Fortress, Broadway', sites: 'apple.com/hk, price.com.hk' },
  JPY: { stores: 'Bic Camera, Yodobashi', sites: 'amazon.co.jp, apple.com/jp' },
  AED: { stores: 'Sharaf DG, Jumbo', sites: 'noon.com, amazon.ae' },
  ZAR: { stores: 'Takealot, Incredible Connection', sites: 'makro.co.za, apple.com/za' },
};

function inCountry(country: string): string {
  if (country === '') return '';
  if (country === 'Eurozone') return ' in the Eurozone';
  return ` in ${country}`;
}

/** The currency the price is in, unless this item was bought under another country's tax. */
export function formTaxCode(currency: string, taxRegion: string): string {
  return taxRegion === '' ? currency : taxRegion;
}

/** What the "i" beside the tax lines says. It follows the country of the selected currency. */
export function taxInfo(regionCode: string): InfoContent {
  const region = taxRegionFor(regionCode);
  return {
    title: regionLabel(region),
    message: `${taxBlurb(region)} Enter it the way the receipt prints it, or leave it blank when the receipt does not show it.`,
  };
}

/** What the "i" beside Purchased from says. The examples follow the selected currency's country. */
export function purchasedFromInfo(regionCode: string): InfoContent {
  const region = taxRegionFor(regionCode);
  const sample = SELLERS[region.code];
  const examples = sample
    ? `a store (${sample.stores}), a website (${sample.sites}), a marketplace, a dealer, or the person you bought it from`
    : 'a store, a website, a marketplace, a dealer, or the person you bought it from';
  return {
    title: 'Purchased from',
    message: `Where you bought it${inCountry(region.country)}: ${examples}. The name is usually printed at the top of the receipt.`,
  };
}

/** What the "i" beside "File this record as" says. Work names the tax for the selected currency. */
export function filedAsInfo(regionCode: string): InfoContent {
  const region = taxRegionFor(regionCode);
  const tax = taxTitle(region.name);
  return {
    title: 'File this record as',
    message: `${RECORD_CLASS_LABELS.personal}, ${RECORD_CLASS_LABELS.school} and ${RECORD_CLASS_LABELS.collectible} are your own files. ${RECORD_CLASS_LABELS.work} is the file for a purchase you may claim${inCountry(region.country)}, including the ${tax} on the receipt. Choosing ${RECORD_CLASS_LABELS.work} is what shows the claim switch. The choice decides which list the record appears in.`,
  };
}

/** What the "i" beside "Tax deductible / claimable" says. The tax name follows the selected currency. */
export function claimableInfo(regionCode: string): InfoContent {
  const region = taxRegionFor(regionCode);
  const code = region.code === '' ? 'your currency' : region.code;
  return {
    title: 'Tax deductible / claimable',
    message: `Turn this on when you plan to claim this item, or the ${region.name} on it${inCountry(region.country)}, as a work expense. Business use is the share used for work, as a whole number from 1 to 100. Use 100 when it is all for work. The Tax summary lists every item you turn on, in ${code}.`,
  };
}
