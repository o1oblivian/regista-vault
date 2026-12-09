/**
 * Ledger row copy. The title is the item. A brand already stored on its own line is not repeated
 * at the front of the name. The subtitle keeps the brand, a model number only when the title does
 * not already show it, the purchase date, and the proof word.
 */

function brandCandidates(brand: string): string[] {
  const full = brand.trim();
  if (full === '') return [];
  const candidates = [full];
  const first = full.split(/\s+(?:x|\/|&)\s+/i)[0]?.trim() ?? '';
  if (first.length >= 2 && first.toLowerCase() !== full.toLowerCase()) candidates.push(first);
  return candidates;
}

/** How many leading characters of `name` are the brand, or 0 when the name does not start with it. */
function leadingBrandLength(name: string, brand: string): number {
  const lowerName = name.toLowerCase();
  for (const candidate of brandCandidates(brand)) {
    if (!lowerName.startsWith(candidate.toLowerCase())) continue;
    const boundary = name.charAt(candidate.length);
    if (boundary !== '' && !/[\s\-:,/]/.test(boundary)) continue;
    return candidate.length;
  }
  return 0;
}

/**
 * The product as one line. The brand is included once, so "Ninja" plus "Ninja DB351SDANZ"
 * stays "Ninja DB351SDANZ", and a name that does not already start with the brand keeps both.
 */
export function productTitleOnce(brand: string, name: string): string {
  const label = brand.trim();
  const title = name.trim();
  if (label === '') return title;
  if (title === '') return label;
  return leadingBrandLength(title, label) > 0 ? title : `${label} ${title}`;
}

/** The holding title: the stored name, without a brand prefix that the subtitle already shows. */
export function ledgerItemTitle(name: string, brand: string): string {
  const trimmed = name.trim();
  const length = leadingBrandLength(trimmed, brand);
  if (length === 0) return trimmed;
  const rest = trimmed.slice(length).replace(/^[\s\-:,/]+/, '').trim();
  return rest === '' ? trimmed : rest;
}

export function ledgerMeta(parts: {
  brand: string;
  modelNumber: string;
  title: string;
  date: string;
  status: string;
}): string {
  const brand = parts.brand.trim();
  const model = parts.modelNumber.trim();
  const title = parts.title.trim().toLowerCase();
  const modelAlreadyShown =
    model !== '' && model.toLowerCase() !== brand.toLowerCase() && title.includes(model.toLowerCase());
  return [brand, modelAlreadyShown ? '' : model, parts.date.trim(), parts.status.trim()].filter(Boolean).join(' · ');
}
