import { REGISTRY_TYPES } from '@/features/registry/registry';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

/**
 * Words that describe a picture rather than the thing in it. "Work" and "top" are here on purpose: a name like
 * "Work top" is not a category, and it is not a work filing.
 */
const STOP = new Set([
  'the', 'and', 'with', 'this', 'that', 'from', 'your', 'item', 'photo', 'image', 'device', 'object', 'product',
  'indoor', 'material', 'font', 'text', 'rectangle', 'electronic', 'electronics', 'gadget', 'technology', 'black',
  'white', 'gray', 'grey', 'blue', 'room', 'person', 'people', 'home', 'work', 'top', 'mini', 'pro', 'max', 'new',
]);

/** Picture words the registry does not already name. */
const EXTRA: readonly { label: string; category: AssetCategory; keywords: string }[] = [
  { label: 'Floodlight', category: 'outdoor', keywords: 'garden patio yard floodlight flood light outdoor lighting' },
  { label: 'Speaker', category: 'audio', keywords: 'loudspeaker bluetooth speaker' },
];

/** Where a household category lands on a Commercial plan, which files a different list. */
const STAND_IN: Partial<Record<AssetCategory, AssetCategory>> = {
  tech: 'it',
  cameras: 'studio',
  audio: 'studio',
  gaming: 'it',
  machinery: 'plant',
  cars: 'vehicles',
  garden: 'grounds',
  safety: 'security',
  appliances: 'hospitality',
  outdoor: 'plant',
  furniture: 'fitout',
  mobility: 'vehicles',
};

function stem(word: string): string {
  return word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

function tokens(text: string): string[] {
  const seen = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 3 || STOP.has(raw)) continue;
    seen.add(stem(raw));
  }
  return [...seen];
}

interface Candidate {
  label: string;
  category: AssetCategory;
  keywords: string;
}

const CANDIDATES: readonly Candidate[] = [
  ...REGISTRY_TYPES.map((type) => ({ label: type.label, category: type.category, keywords: type.keywords ?? '' })),
  ...EXTRA,
];

function allowedCategory(category: AssetCategory, allowed: ReadonlySet<string>): AssetCategory | null {
  if (allowed.has(category)) return category;
  const standIn = STAND_IN[category];
  return standIn && allowed.has(standIn) ? standIn : null;
}

/**
 * The category a piece of text is most likely about: a photo label, words read off the item, or a typed name.
 * Only categories in `allowed` are returned, so a Residential plan is never handed a business category.
 * Null when nothing matches well enough to be worth pre-selecting.
 */
export function suggestCategory(text: string, allowed: readonly AssetCategory[] = ASSET_CATEGORIES): AssetCategory | null {
  const words = tokens(text);
  if (words.length === 0) return null;
  const allow = new Set<string>(allowed);
  let best: { category: AssetCategory; score: number } | null = null;

  for (const candidate of CANDIDATES) {
    const category = allowedCategory(candidate.category, allow);
    if (!category) continue;
    const labelWords = new Set(tokens(candidate.label));
    const keywordWords = new Set(tokens(candidate.keywords));
    let score = 0;
    for (const word of words) {
      if (labelWords.has(word)) score += 3;
      else if (keywordWords.has(word)) score += 2;
    }
    if (best === null || score > best.score) best = { category, score };
  }
  return best && best.score >= 2 ? best.category : null;
}

const VAGUE = new Set([
  'electronic', 'electronics', 'gadget', 'technology', 'device', 'object', 'product', 'indoor', 'material', 'font',
  'text', 'rectangle', 'equipment', 'machine', 'hardware',
]);

/**
 * What to call the thing in a photo, from the labeller's words. A known kind of item ("Laptop") wins. A vague word
 * such as "electronic device" is skipped. Null when nothing is specific enough to show.
 */
export function suggestItemName(labels: readonly string[]): string | null {
  const words = tokens(labels.join(' '));
  let best: { label: string; score: number } | null = null;
  for (const candidate of CANDIDATES) {
    const labelWords = new Set(tokens(candidate.label));
    const keywordWords = new Set(tokens(candidate.keywords));
    let score = 0;
    for (const word of words) {
      if (labelWords.has(word)) score += 3;
      else if (keywordWords.has(word)) score += 2;
    }
    if (score > (best?.score ?? 0)) best = { label: candidate.label, score };
  }
  if (best && best.score >= 2) return best.label;

  for (const label of labels) {
    const clean = label.replace(/\s+/g, ' ').trim();
    const parts = clean.toLowerCase().split(' ').filter((part) => part.length >= 3);
    if (parts.length === 0 || parts.every((part) => VAGUE.has(part))) continue;
    return clean.length > 28 ? `${clean.slice(0, 27)}…` : clean;
  }
  return null;
}
