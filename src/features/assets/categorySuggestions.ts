import { CATEGORY_SHORT_LABELS } from '@/domain/assets/categories';
import { normalizeText } from '@/features/catalog/logic/fuzzySearch';
import { findType } from '@/features/registry/registry';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

import { LINE_PATTERNS, WEAK_NOUNS, cuesFor } from './categoryLexicon';

/**
 * Everything known about an item that says what kind it is. Any of it can be missing: a typed name alone is enough
 * to get a suggestion, and each extra signal (a scan, a printed label, the owner's own history) firms it up.
 */
export interface CategorySignals {
  name?: string;
  brand?: string;
  modelNumber?: string;
  /** A registry type id, when a type of item was chosen. The strongest signal there is. */
  itemType?: string;
  /** The product listing's own title and category trail, from a barcode or catalog lookup. */
  listing?: string;
  /** Text read off the printed label. Noisy, so only brands and model lines count from it. */
  label?: string;
  /** The category this exact product (its barcode or model number) was last filed under on this phone. */
  remembered?: AssetCategory;
  /** How many of the owner's own items of this brand sit in each category. */
  brandHistory?: Partial<Record<AssetCategory, number>>;
}

export interface CategorySuggestion {
  category: AssetCategory;
  /** One plain line on why, such as `“headphones” in the name`. */
  reason: string;
  score: number;
  /** True when this one is clear enough to be filled in for the owner, who can still change it. */
  best: boolean;
}

const WEIGHT = {
  type: 10,
  remembered: 9,
  line: 7,
  brand: 5,
  pattern: 5,
  noun: 3,
  weakNoun: 2,
  /** The last word of a name is usually what the thing is. */
  head: 2,
  /** A printed label has a lot of unrelated words on it. */
  labelFactor: 0.5,
} as const;

/** The lowest score worth showing as a suggestion. */
export const MIN_SUGGESTED = 3;
/** What the leader must reach, and lead by, to be filled in without being asked. */
export const CONFIDENT_SCORE = 5;
export const CONFIDENT_MARGIN = 2;
/** The most one cue list can add, so a long listing cannot drown a clear name. */
const MAX_PER_SOURCE = 14;

/** A household category that a Commercial plan files somewhere else. */
const STAND_IN: Partial<Record<AssetCategory, AssetCategory>> = {
  tech: 'it',
  electronics: 'telecom',
  accessories: 'it',
  cameras: 'studio',
  audio: 'studio',
  instruments: 'studio',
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

type CueKind = 'noun' | 'brand' | 'line';

interface Cue {
  category: AssetCategory;
  kind: CueKind;
  /** The cue as written, for showing. */
  text: string;
  tokens: string[];
  weak: boolean;
}

let cueIndex: Cue[] | null = null;

function cues(): Cue[] {
  if (cueIndex) return cueIndex;
  const built: Cue[] = [];
  for (const category of ASSET_CATEGORIES) {
    const lists = cuesFor(category);
    const add = (kind: CueKind, texts: readonly string[]) => {
      for (const text of texts) {
        const tokens = normalizeText(text).split(' ').filter(Boolean);
        if (tokens.length > 0) built.push({ category, kind, text, tokens, weak: kind === 'noun' && WEAK_NOUNS.has(tokens.join(' ')) });
      }
    };
    add('noun', lists.nouns);
    add('brand', lists.brands);
    add('line', lists.lines);
  }
  // Longer cues first, so "power bank" claims its words before "bank" can. At equal length the stronger kind goes first,
  // so a maker's name is counted as a maker rather than as a plain word.
  const rank: Record<CueKind, number> = { line: 0, brand: 1, noun: 2 };
  cueIndex = built.sort((a, b) => b.tokens.length - a.tokens.length || rank[a.kind] - rank[b.kind]);
  return cueIndex;
}

/** Where in `tokens` the cue sits, as the index of its last word, or -1. */
function locate(tokens: readonly string[], cue: Cue): number {
  const last = cue.tokens.length - 1;
  const tail = cue.tokens[last];
  // A model code ("1000xm") is matched by its start, since the word in a name carries a suffix ("1000xm5").
  const prefix = cue.kind === 'line' && /\d/.test(tail);
  // A model line is also written joined to its number: "Watch6", "Buds2".
  const numbered = cue.kind === 'line';
  for (let start = 0; start + cue.tokens.length <= tokens.length; start += 1) {
    let matched = true;
    for (let offset = 0; offset < last && matched; offset += 1) matched = tokens[start + offset] === cue.tokens[offset];
    if (!matched) continue;
    const word = tokens[start + last];
    // A noun matches its plural and singular ("headphone" for "headphones").
    const singular = tail.endsWith('s') && !tail.endsWith('ss') ? tail.slice(0, -1) : null;
    const ok =
      word === tail ||
      (cue.kind === 'noun' && (word === `${tail}s` || word === `${tail}es` || word === singular)) ||
      (prefix && word.startsWith(tail)) ||
      (numbered && word.startsWith(tail) && /^\d{1,2}$/.test(word.slice(tail.length)));
    if (ok) return start + last;
  }
  return -1;
}

function titleCase(text: string): string {
  return text.replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

type Source = 'name' | 'listing' | 'label';

interface Evidence {
  weight: number;
  reason: string;
  /** Which reason is shown when a category has several. Usually its weight; the owner's own history goes first. */
  rank: number;
}

type Votes = Map<AssetCategory, { score: number; evidence: Evidence[] }>;

function vote(votes: Votes, category: AssetCategory, weight: number, reason: string, rank = weight): void {
  const entry = votes.get(category) ?? { score: 0, evidence: [] };
  entry.score += weight;
  entry.evidence.push({ weight, reason, rank });
  votes.set(category, entry);
}

function reasonFor(cue: Cue, source: Source): string {
  const label = CATEGORY_SHORT_LABELS[cue.category];
  if (source === 'listing') return `The listing says “${cue.text}”`;
  if (source === 'label') return cue.kind === 'brand' ? `${titleCase(cue.text)} is on the label` : `The label says “${cue.text}”`;
  if (cue.kind === 'brand') return `${titleCase(cue.text)} usually means ${label}`;
  if (cue.kind === 'line') return `${titleCase(cue.text)} is a ${label} model`;
  return `“${cue.text}” in the name`;
}

/** Where a name stops being about the item and starts naming the device it is for: "Case for Galaxy S24". */
function aboutTheItem(tokens: readonly string[]): readonly string[] {
  for (let index = 1; index < tokens.length; index += 1) {
    const word = tokens[index];
    const next = tokens[index + 1];
    if (word === 'for' || word === 'fits' || (word === 'compatible' && next === 'with') || (word === 'works' && next === 'with')) {
      return tokens.slice(0, index);
    }
  }
  return tokens;
}

/** Accessories made for a device. Wherever one sits in a title, it is what the title sells, not the device. */
const FOR_A_DEVICE = new Set(['case', 'cover', 'charger', 'cable', 'adapter', 'strap', 'mount', 'holder', 'sleeve', 'protector', 'dock', 'skin', 'bumper', 'stand']);

/** The last kind-of-thing word in a name, which is what the name is about: "iPhone 15 Case Silicone" is a case. */
function headNounPosition(tokens: readonly string[], nameLength: number): number {
  let head = -1;
  for (const cue of cues()) {
    if (cue.kind !== 'noun') continue;
    const end = locate(tokens, cue);
    if (end < nameLength) head = Math.max(head, end);
  }
  return head;
}

/**
 * Counts the cues among `tokens` toward their categories. The first `nameLength` words are the name; any after them
 * are its brand and model, which count but are never what the item is. A name earns the head-noun bonus.
 */
function scoreTokens(votes: Votes, tokens: readonly string[], nameLength: number, source: Source): void {
  const normalized = tokens.join(' ');
  const covered = new Map<AssetCategory, boolean[]>();
  const added = new Map<AssetCategory, number>();
  const headIndex = source === 'name' ? headNounPosition(tokens, nameLength) : -1;

  for (const cue of cues()) {
    // A printed label is full of unrelated words; only a maker or a model line on it means anything.
    if (source === 'label' && cue.kind === 'noun') continue;
    // A listing's brand is already in the name, and its wording is loose.
    if (source === 'listing' && cue.kind === 'brand') continue;
    const end = locate(tokens, cue);
    if (end < 0) continue;
    const used = covered.get(cue.category) ?? tokens.map(() => false);
    const span = Array.from({ length: cue.tokens.length }, (_, offset) => end - cue.tokens.length + 1 + offset);
    if (span.every((index) => used[index])) continue;
    for (const index of span) used[index] = true;
    covered.set(cue.category, used);

    let weight: number = cue.kind === 'line' ? WEIGHT.line : cue.kind === 'brand' ? WEIGHT.brand : cue.weak ? WEIGHT.weakNoun : WEIGHT.noun;
    if (cue.kind === 'noun' && source === 'name') {
      const forADevice = cue.category === 'accessories' && FOR_A_DEVICE.has(cue.tokens[cue.tokens.length - 1]);
      if (end === headIndex || forADevice) weight += WEIGHT.head;
    }
    if (source === 'label') weight *= WEIGHT.labelFactor;
    const room = MAX_PER_SOURCE - (added.get(cue.category) ?? 0);
    if (room <= 0) continue;
    weight = Math.min(weight, room);
    added.set(cue.category, (added.get(cue.category) ?? 0) + weight);
    vote(votes, cue.category, weight, reasonFor(cue, source));
  }

  for (const entry of LINE_PATTERNS) {
    if (source === 'label' || !entry.pattern.test(normalized)) continue;
    vote(votes, entry.category, WEIGHT.pattern, source === 'listing' ? `The listing says ${entry.label}` : `${entry.label} is a ${CATEGORY_SHORT_LABELS[entry.category]} model`);
  }
}

function mergeVotes(into: Votes, from: Votes): void {
  for (const [category, entry] of from) {
    const target = into.get(category) ?? { score: 0, evidence: [] };
    target.score += entry.score;
    target.evidence.push(...entry.evidence);
    into.set(category, target);
  }
}

function wordsOf(raw: string | undefined): string[] {
  const normalized = normalizeText(raw ?? '');
  return normalized.length < 2 ? [] : normalized.split(' ');
}

/**
 * Reads one piece of text. `extra` is more words about the same item (its brand and model) that count but are never
 * taken for the word that names the thing.
 */
function readText(votes: Votes, raw: string | undefined, source: Source, extra?: string): void {
  const words = wordsOf(raw);
  const more = wordsOf(extra);
  if (words.length + more.length === 0) return;
  // What the title says it is, ahead of any "for <device>". Only when that part says nothing is the rest read too.
  const about = aboutTheItem(words);
  const first: Votes = new Map();
  scoreTokens(first, [...about, ...more], about.length, source);
  if (first.size > 0 || about.length === words.length) {
    mergeVotes(votes, first);
    return;
  }
  scoreTokens(votes, [...words, ...more], words.length, source);
}

/** What the owner's own items of a brand say. It firms up a guess; it is never enough to overrule a clear name. */
function readHistory(votes: Votes, brand: string, history: Partial<Record<AssetCategory, number>> | undefined): void {
  const entries = Object.entries(history ?? {}).filter(([, count]) => (count ?? 0) > 0) as [AssetCategory, number][];
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  if (total === 0 || brand.trim() === '') return;
  for (const [category, count] of entries) {
    const share = count / total;
    const weight = total >= 3 && share >= 0.8 ? 4 : share >= 0.6 ? 2 : 1;
    const owned = `${count} other ${titleCase(brand.trim().toLowerCase())} ${count === 1 ? 'item' : 'items'}`;
    vote(votes, category, weight, `You filed ${owned} under ${CATEGORY_SHORT_LABELS[category]}`, weight + 4);
  }
}

/**
 * The categories an item most likely belongs in, best first, each with the reason in plain words. Only categories in
 * `allowed` are returned, and a household category is carried over to its business counterpart on a Commercial plan.
 * `best` is set on the first one only when it is clear enough to fill in for the owner.
 */
export function suggestCategories(
  signals: CategorySignals,
  allowed: readonly AssetCategory[] = ASSET_CATEGORIES,
  max = 3
): CategorySuggestion[] {
  const votes: Votes = new Map();

  const type = findType(signals.itemType);
  if (type) vote(votes, type.category, WEIGHT.type, `Chosen type: ${type.label}`);
  if (signals.remembered) vote(votes, signals.remembered, WEIGHT.remembered, 'You filed this product before');

  readText(votes, signals.name, 'name', [signals.brand, signals.modelNumber].filter(Boolean).join(' '));
  readText(votes, signals.listing, 'listing');
  readText(votes, signals.label, 'label');
  readHistory(votes, signals.brand ?? '', signals.brandHistory);

  const permitted = new Set<AssetCategory>(allowed);
  const merged: Votes = new Map();
  for (const [category, entry] of votes) {
    const target = permitted.has(category) ? category : STAND_IN[category];
    if (!target || !permitted.has(target)) continue;
    const into = merged.get(target) ?? { score: 0, evidence: [] };
    into.score += entry.score;
    into.evidence.push(...entry.evidence);
    merged.set(target, into);
  }

  const ranked = [...merged.entries()]
    .map(([category, entry]) => ({
      category,
      score: entry.score,
      reason: [...entry.evidence].sort((a, b) => b.rank - a.rank)[0].reason,
    }))
    .filter((entry) => entry.score >= MIN_SUGGESTED)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, max));

  return ranked.map((entry, index) => ({
    ...entry,
    best: index === 0 && entry.score >= CONFIDENT_SCORE && entry.score - (ranked[1]?.score ?? 0) >= CONFIDENT_MARGIN,
  }));
}

/** The one category clear enough to fill in without asking, or null when the owner should choose. */
export function confidentCategory(signals: CategorySignals, allowed: readonly AssetCategory[] = ASSET_CATEGORIES): CategorySuggestion | null {
  const [first] = suggestCategories(signals, allowed, 2);
  return first?.best ? first : null;
}

/**
 * The category to show selected on the category step. A manual choice always stands; otherwise the top-ranked
 * suggestion is selected, so the details step that follows uses the same category the suggestion list led with.
 */
export function autoSelectedCategory(
  current: AssetCategory | '',
  suggestions: readonly CategorySuggestion[],
  manualChoice: boolean
): AssetCategory | '' {
  if (manualChoice) return current;
  return suggestions[0]?.category ?? current;
}
