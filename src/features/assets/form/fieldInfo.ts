import { RECORD_CLASS_LABELS } from '@/domain/records/recordClass';
import { regionLabel, taxBlurb, taxRegionFor, taxTitle } from '@/domain/tax/taxRegions';
import type { RecordClass } from '@/types/asset';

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
    message: `${RECORD_CLASS_LABELS.personal} and ${RECORD_CLASS_LABELS.collectible} are your own files. ${RECORD_CLASS_LABELS.work} is the file for a purchase you may claim${inCountry(region.country)}, including the ${tax} on the receipt. ${RECORD_CLASS_LABELS.school} is the file for kids' and school items, which you can also mark as claimable, for example for school rebates, education credits, health/NDIS or insurance. Choosing ${RECORD_CLASS_LABELS.work} or ${RECORD_CLASS_LABELS.school} is what shows the claim switch. The choice decides which list the record appears in.`,
  };
}

/** What the "i" beside "Tax deductible / claimable" says. The tax name follows the selected currency. */
export function claimableInfo(regionCode: string, recordClass: RecordClass | '' = ''): InfoContent {
  const region = taxRegionFor(regionCode);
  const code = region.code === '' ? 'your currency' : region.code;
  const summary = `The Tax summary lists every item you turn on, in ${code}.`;
  const purpose =
    recordClass === 'school'
      ? 'for school rebates, education credits, health/NDIS or insurance. School use is the share used for school or family claims, as a whole number from 1 to 100. Use 100 when it is all for that.'
      : 'as a work expense. Business use is the share used for work, as a whole number from 1 to 100. Use 100 when it is all for work.';
  return {
    title: 'Tax deductible / claimable',
    message: `Turn this on when you plan to claim this item, or the ${region.name} on it${inCountry(region.country)}, ${purpose} ${summary}`,
  };
}

/** The line under the "Tax deductible / claimable" switch. A School / Kids file speaks of family claims, every other file of work ones. */
export function claimHint(recordClass: RecordClass | '', taxName: string): string {
  return recordClass === 'school'
    ? 'Turn on if you plan to claim this item for school rebates, education credits, health/NDIS, or insurance.'
    : `Turn on if you plan to claim this item, or the ${taxName} on it, as a business or work expense.`;
}

/** The share-of-use field under the claim switch, worded for the file the record is in. */
export function claimUseCopy(recordClass: RecordClass | ''): { label: string; info: InfoContent } {
  if (recordClass === 'school') {
    return {
      label: 'School use (%)',
      info: {
        title: 'School use',
        message:
          'The share of this item that is used for school or family claims, as a whole number from 1 to 100. Use 100 when it is all for that, and a lower number when you also use it for something else. Your accountant or adviser decides how it applies.',
      },
    };
  }
  return {
    label: 'Business use (%)',
    info: {
      title: 'Business use',
      message:
        'The share of this item that is used for work or business, as a whole number from 1 to 100. Use 100 when it is all for work, and a lower number when you also use it personally. Your accountant decides how it applies.',
    },
  };
}
