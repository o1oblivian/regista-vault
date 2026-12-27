import { matchRetailer } from '@/features/assets/logic/retailers';
import { isRetailerName, productTitleParts, tidy } from '@/features/catalog/online/textClean';

import { factFromSpec, flat } from './itemFacts';

const NOT_A_BRAND =
  /^(?:unbranded|generic|no brand|none|n\/?a|unknown|does not apply|other|products?|collections?|categor(?:y|ies)|items?|shop|store|catalog(?:ue)?s?|browse|search|deals)$/i;
/** On the list of shops, but they also make the things they sell. */
const ALSO_MAKERS = new Set([
  'apple', 'samsung', 'ikea', 'sony', 'lg', 'panasonic', 'dyson', 'anker', 'belkin', 'dell', 'hp', 'lenovo',
  'asus', 'acer', 'microsoft', 'nike', 'adidas', 'uniqlo',
]);

function hostLabel(url: string): string {
  try {
    return flat(new URL(url).hostname.replace(/^www\./i, '').split('.')[0] ?? '');
  } catch {
    return '';
  }
}

/**
 * The maker's name, or undefined when the value is a shop. Known shops are refused, and "Sony | JB Hi-Fi" is cut to
 * "Sony". A name that matches the page's own address may be an unknown shop, so it counts only when the product is
 * named after it or the page also states it as the manufacturer.
 */
export function guardBrand(
  value: string | undefined,
  from: { url?: string; name?: string; manufacturer?: string } = {}
): string | undefined {
  const brand = tidy(productTitleParts(value ?? '').title);
  const key = flat(brand);
  if (key === '' || brand.length > 40 || NOT_A_BRAND.test(brand)) return undefined;
  const shop = matchRetailer(brand);
  if (shop ? !ALSO_MAKERS.has(flat(shop.name)) : isRetailerName(brand)) return undefined;
  if (from.url && hostLabel(from.url) === key) {
    const makersOwn = flat(from.name ?? '').includes(key) || flat(from.manufacturer ?? '') === key;
    if (!makersOwn) return undefined;
  }
  return brand;
}

const MEASURED = /^(?:capacity(?: \(.+\))?|power \(w\)|voltage|energy rating)$/i;

/** Spec rows from a code or a page. A capacity, power, voltage or energy rating stays only when it reads as one. */
export function guardSpecs(specs: readonly { key: string; value: string }[]): { key: string; value: string }[] {
  return specs.flatMap((row) => {
    const key = row.key.trim();
    if (!MEASURED.test(key)) return [row];
    const value = Object.values(factFromSpec(key, row.value)).find(
      (found): found is string => typeof found === 'string' && found !== ''
    );
    if (!value) return [];
    return [{ key: row.key, value: /^capacity \(/i.test(key) ? (value.split(' ')[0] ?? value) : value }];
  });
}
