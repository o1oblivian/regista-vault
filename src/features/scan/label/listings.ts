/**
 * Checks a label against catalog listings: whether a listing is the same product, and which brand the listings vote for.
 */

import { type LabelReading } from './labelText';

/** The title words a search result must share with the label before it can vouch for a brand. */
function words(value: string): string[] {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== '');
}

export interface TitledProduct {
  title: string;
  brand?: string;
}

/** Words too common in product titles to show two titles are about the same product. */
const COMMON_WORDS = new Set(['the', 'and', 'for', 'with', 'men', 'mens', 'women', 'womens', 'unisex', 'kids', 'new', 'size', 'usa', 'made']);

function lettersAndDigits(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/**
 * False when a listing has nothing in common with a label that named the product: no shared word in the name or
 * brand, and not the label's model number either. A catalog hit for the wrong product (a barcode misread, a stale
 * listing, a page that is not the product) then cannot replace what the label says. A label with no name or brand
 * to compare, only a number, has nothing to contradict, so the listing stands.
 */
export function listingAgreesWithLabel(
  reading: LabelReading | undefined,
  listing: { title?: string; brand?: string; model?: string }
): boolean {
  if (!reading) return true;
  const own = new Set(
    words([reading.name, reading.brand, ...reading.brandCandidates].filter(Boolean).join(' ')).filter(
      (word) => word.length >= 3 && !COMMON_WORDS.has(word)
    )
  );
  if (own.size === 0) return true;

  const labelModel = lettersAndDigits(reading.modelNumber ?? '');
  const listedModel = lettersAndDigits(listing.model ?? '');
  const joined = [listing.title, listing.brand, listing.model].filter(Boolean).join(' ');
  if (labelModel.length >= 4) {
    if (lettersAndDigits(joined).includes(labelModel)) return true;
    if (listedModel.length >= 4 && (labelModel.includes(listedModel) || listedModel.includes(labelModel))) return true;
  }
  return words(joined).some((word) => own.has(word));
}

/** How many listings put `candidate` in front of the label's own name or model words. */
function votesFor(candidate: string, key: readonly string[], listings: readonly TitledProduct[]): number {
  const own = words(candidate);
  const phrase = own.join(' ');
  // The candidate may be printed inside the name line (`Breville the Barista Express`), so it is not matched against itself.
  const rest = key.filter((word) => !own.includes(word));
  if (phrase === '' || rest.length === 0) return 0;
  const needed = Math.max(1, Math.ceil(rest.length * 0.6));
  let votes = 0;
  for (const listing of listings) {
    const tokens = words(listing.title);
    const present = rest.filter((word) => tokens.includes(word));
    if (present.length < needed) continue;
    const start = Math.min(...present.map((word) => tokens.indexOf(word)));
    const before = ` ${tokens.slice(0, start).join(' ')} `;
    if (before.includes(` ${phrase} `)) votes += 1;
    else if (listing.brand && words(listing.brand).join(' ') === phrase) votes += 2;
  }
  return votes;
}

/**
 * The brand that product listings put in front of this label's product name. A label shows a logo, not a field
 * called "brand", so a word on the label counts as the brand only when listings for the same name or model
 * lead with it. No list of brands is involved: a word that no listing agrees on is dropped.
 */
export function brandFromListings(reading: LabelReading, listings: readonly TitledProduct[]): string | undefined {
  const key = words(reading.name ?? reading.modelNumber ?? '');
  if (key.length === 0 || reading.brandCandidates.length === 0) return undefined;

  let best: { candidate: string; votes: number } | undefined;
  for (const candidate of reading.brandCandidates) {
    const count = votesFor(candidate, key, listings);
    if (count === 0) continue;
    const longer = best && count === best.votes && words(candidate).length > words(best.candidate).length;
    if (!best || count > best.votes || longer) best = { candidate, votes: count };
  }
  return best?.candidate;
}

/** The label words tried as a brand when listings for the bare name do not name one. Each costs a search. */
const MAX_BRAND_PROBES = 2;

/**
 * Finds the brand behind a logo with product searches, with no list of brands. It searches the bare name first:
 * listings that lead with a label word vouch for it. Search that only completes what is typed (most keyless
 * product catalogs) does not name a brand there, so the first few label words are also tried in front of the name.
 * A real brand has completions (`Saucony Progrid Omni 9 Black`); a colour or a size word has none. When several
 * words pass, the shortest wins, since `Saucony` is the brand and `Saucony Originals` a line within it.
 */
export async function brandFromSearch(
  reading: LabelReading,
  search: (query: string) => Promise<readonly TitledProduct[]>
): Promise<string | undefined> {
  const name = reading.name ?? reading.modelNumber;
  const key = words(name ?? '');
  if (!name || key.length === 0 || reading.brandCandidates.length === 0) return undefined;

  const probes = reading.brandCandidates.slice(0, MAX_BRAND_PROBES);
  const ask = (query: string) => search(query).catch(() => [] as readonly TitledProduct[]);
  const [plain, ...fronted] = await Promise.all([ask(name), ...probes.map((candidate) => ask(`${candidate} ${name}`))]);

  const named = brandFromListings(reading, plain);
  if (named) return named;

  let best: string | undefined;
  probes.forEach((candidate, index) => {
    if (votesFor(candidate, key, fronted[index]) === 0) return;
    if (!best || words(candidate).length < words(best).length) best = candidate;
  });
  return best;
}
