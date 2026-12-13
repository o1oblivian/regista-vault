import type { CatalogFilterId } from '../filters';
import { MODEL_CATALOG } from '../models/modelCatalog';
import { type ModelSpec } from '../models/modelTypes';

/** Lower-case, accent-free, letters and digits only: "Hermès Birkin-25" -> "hermes birkin 25". */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string, maxDistance: number): number {
  if (Math.abs(a.length - b.length) > maxDistance) return maxDistance + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMinimum = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      current.push(value);
      if (value < rowMinimum) rowMinimum = value;
    }
    if (rowMinimum > maxDistance) return maxDistance + 1;
    previous = current;
  }
  return previous[b.length];
}

interface IndexedModel {
  model: ModelSpec;
  order: number;
  words: string[];
  /** All words joined with no spaces, so "a7iv" finds "A7 IV" and "gmtmaster" finds "GMT-Master". */
  squashed: string;
  brandWords: string[];
}

const INDEX: readonly IndexedModel[] = MODEL_CATALOG.map((model, order) => {
  const text = normalizeText(`${model.brand} ${model.modelName} ${model.defaultRefNumber} ${model.searchTerms ?? ''}`);
  const words = text.split(' ');
  return {
    model,
    order,
    words,
    squashed: words.join(''),
    brandWords: normalizeText(model.brand).split(' '),
  };
});

/** How well one typed word matches the model, 0 for no match. Higher is closer. */
function scoreToken(token: string, entry: IndexedModel): number {
  let best = 0;
  const allowedTypos = token.length >= 8 ? 2 : token.length >= 4 ? 1 : 0;

  for (const word of entry.words) {
    if (word === token) return 100;
    if (word.startsWith(token)) best = Math.max(best, 80);
    else if (token.length >= 3 && word.includes(token)) best = Math.max(best, 55);
    else if (allowedTypos > 0) {
      const distance = levenshtein(token, word.slice(0, token.length + 1), allowedTypos);
      if (distance <= allowedTypos) best = Math.max(best, 45 - distance * 10);
    }
  }
  if (best === 0 && token.length >= 2 && entry.squashed.includes(token)) best = 40;
  return best;
}

function scoreModel(tokens: readonly string[], entry: IndexedModel): number {
  let total = 0;
  for (const token of tokens) {
    const score = scoreToken(token, entry);
    if (score === 0) return 0; // every typed word must match something
    total += score;
    if (entry.brandWords.includes(token)) total += 10;
  }
  return total;
}

/**
 * Searches the model catalog as you type. Every word must match: exactly, as a prefix, inside a word,
 * across a squashed spelling ("a7iv"), or within a typo or two ("submarnier"). Accents and punctuation
 * are ignored. An empty query lists the filtered catalog in its curated order.
 */
export function searchCatalog(query: string, filter: CatalogFilterId): ModelSpec[] {
  const candidates = filter === 'all' ? INDEX : INDEX.filter((entry) => entry.model.category === filter);
  const tokens = normalizeText(query).split(' ').filter(Boolean);
  if (tokens.length === 0) return candidates.map((entry) => entry.model);

  return candidates
    .map((entry) => ({ entry, score: scoreModel(tokens, entry) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.order - b.entry.order)
    .map((result) => result.entry.model);
}
