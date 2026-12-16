/**
 * Major shops the purchase field can complete. The official name is what gets saved.
 * `email` is a customer-support address the shop itself publishes. Shops that only offer a
 * form or a phone number are still listed, so the name can be normalised, and the claim is
 * not sent to an address that was guessed.
 */

export interface Retailer {
  name: string;
  email?: string;
  /** Compact forms of the name and its aliases: "jb hi-fi" and "jbhifi" both become "jbhifi". */
  aliases: readonly string[];
}

/** Spec row that holds the shop's support address on the item. */
export const SUPPORT_EMAIL_SPEC = 'Support email';

function compact(text: string): string {
  return text.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
}

function shop(name: string, aliases: readonly string[], email?: string): Retailer {
  const keys = new Set([compact(name), ...aliases.map(compact)].filter((key) => key.length >= 2));
  return { name, ...(email ? { email } : {}), aliases: [...keys] };
}

export const RETAILERS: readonly Retailer[] = [
  shop('Harvey Norman', ['harvey norman']),
  shop('JB Hi-Fi', ['jb hi-fi', 'jb hifi', 'jb hi fi', 'jbhifi']),
  shop('The Good Guys', ['the good guys', 'good guys']),
  shop('Bunnings', ['bunnings warehouse'], 'customersupport@bunnings.com.au'),
  shop('Officeworks', ['office works'], 'support@officeworks.com.au'),
  shop('Amazon AU', ['amazon au', 'amazon.com.au', 'amazon com au']),
  shop('Amazon', ['amazon.com', 'amazoncom']),
  shop('Apple', ['apple store']),
  shop('Samsung', ['samsung store']),
  shop('Kmart', ['k-mart', 'kmart australia']),
  shop('Big W', ['bigw', 'big w']),
  shop('Walmart', ['wal mart', 'wal-mart']),
  shop('Target', ['target australia', 'target us']),
  shop('Best Buy', ['bestbuy', 'best buy']),
  shop('Costco', ['costco wholesale']),
  shop('IKEA', ['ikea']),
];

const DIRECTORY_EMAILS = new Set(
  RETAILERS.flatMap((retailer) => (retailer.email ? [retailer.email.toLowerCase()] : []))
);

/** True when this address is one the directory saved, so a custom shop can drop it. */
export function isDirectorySupportEmail(email: string): boolean {
  return DIRECTORY_EMAILS.has(email.trim().toLowerCase());
}

/** The shop this text names, when it is one of the known ones. Custom names return nothing. */
export function matchRetailer(text: string): Retailer | undefined {
  const key = compact(text);
  if (key.length < 2) return undefined;
  return RETAILERS.find((retailer) => retailer.aliases.includes(key));
}

/** Shops to offer while the name is still being typed. An exact official name offers nothing. */
export function retailerSuggestions(text: string): readonly Retailer[] {
  const key = compact(text);
  if (key.length < 2) return [];
  const exact = matchRetailer(text);
  if (exact && compact(exact.name) === key) return [];
  return RETAILERS.filter((retailer) => retailer.aliases.some((alias) => alias.includes(key))).slice(0, 6);
}
