import type { Asset } from '@/types/asset';

/** The agency behind a notice. `oecd` is the GlobalRecalls portal, which relays 40+ countries. */
export type RecallSource = 'oecd' | 'safetygate' | 'cpsc' | 'accc' | 'opss' | 'healthcanada' | 'nz';

export const SOURCE_NAMES: Record<RecallSource, string> = {
  oecd: 'OECD GlobalRecalls',
  safetygate: 'EU Safety Gate',
  cpsc: 'US CPSC',
  accc: 'Australia ACCC',
  opss: 'UK OPSS',
  healthcanada: 'Health Canada',
  nz: 'NZ Product Safety',
};

/** Every agency, in the order the notice and the screen list them. */
export const ALL_SOURCES = Object.keys(SOURCE_NAMES) as RecallSource[];

/** One public product recall, reduced to what matching and display need. */
export interface Recall {
  /** Unique across sources, for example `cpsc:24-123`. */
  id: string;
  source: RecallSource;
  /** ISO country of the agency (`EU` for Safety Gate). Absent on notices saved before the worldwide feed. */
  country?: string;
  /** Brand named by the agency, when it names one. */
  brand?: string;
  title: string;
  /** Trimmed so the saved list stays small. */
  summary: string;
  url: string;
  /** ISO YYYY-MM-DD, or empty when the feed gave none we could read. */
  date: string;
  hazard?: string;
  remedy?: string;
  products: { name: string; model?: string }[];
}

export type MatchConfidence = 'likely' | 'possible';

export interface RecallMatch {
  asset: Asset;
  recall: Recall;
  /** `likely`: the model matches. `possible`: the brand and the kind of product match, so check the notice. */
  confidence: MatchConfidence;
  /** Plain words for why it matched, shown so the owner can judge it. */
  reason: string;
}

const SUMMARY_LIMIT = 400;

export function trimSummary(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > SUMMARY_LIMIT ? `${clean.slice(0, SUMMARY_LIMIT - 1)}…` : clean;
}

/** Lowercase letters and digits only, so "WH-1000XM5" and "wh 1000 xm5" compare equal. */
export function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function words(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word !== '');
}

const FILLER = new Set(['the', 'and', 'for', 'with', 'new', 'pro', 'max', 'mini', 'set', 'kit', 'pack', 'home', 'black', 'white']);

/** Words from an item's own name that say what kind of thing it is. Brand names are left out. */
function kindWords(asset: Asset, brandWords: ReadonlySet<string>): string[] {
  const own = [...words(asset.name), ...words(asset.itemType ?? '')];
  return own.filter((word) => word.length >= 4 && !FILLER.has(word) && !brandWords.has(word) && !/^\d+$/.test(word));
}

/** True when `model` is long and specific enough to trust as a match key. */
function usableModel(model: string): boolean {
  const key = squash(model);
  return key.length >= 4 && /\d/.test(key);
}

/**
 * How one recall relates to one item, or null when it does not. This only compares public notice text with what
 * the owner recorded, on this device; nothing about the owner's items leaves the phone.
 *
 * - A recalled model equal to the item's model is `likely`. A model long enough and specific enough appearing
 *   in the notice's title or product names is `likely` too.
 * - Otherwise the brand must appear in the title or product names *and* the item's kind of product must too
 *   (a "Sony" notice about headphones does not flag a Sony camera). That is `possible`.
 * - A brand alone never matches, and a short or all-letter model never matches by itself.
 */
export function matchOne(asset: Asset, recall: Recall): RecallMatch | null {
  const model = squash(asset.modelNumber);
  const heading = [recall.title, recall.brand ?? '', ...recall.products.map((p) => p.name)].join(' ');
  const headingSquashed = squash(heading);
  const headingWords = new Set(words(heading));

  if (usableModel(asset.modelNumber)) {
    if (recall.products.some((product) => product.model !== undefined && squash(product.model) === model)) {
      return { asset, recall, confidence: 'likely', reason: `Model ${asset.modelNumber} is listed in this recall` };
    }
    const inText = model.length >= 6 ? headingSquashed.includes(model) : headingWords.has(model);
    if (inText) return { asset, recall, confidence: 'likely', reason: `Model ${asset.modelNumber} appears in this notice` };
  }

  const brandWordList = words(asset.brand).filter((word) => word.length >= 3);
  if (brandWordList.length === 0) return null;
  const brandInNotice = brandWordList.every((word) => headingWords.has(word));
  if (!brandInNotice) return null;
  const kind = kindWords(asset, new Set(brandWordList)).find((word) => headingWords.has(word));
  if (!kind) return null;
  return { asset, recall, confidence: 'possible', reason: `${asset.brand} and "${kind}" appear in this notice` };
}

/**
 * Every item that a recall might concern, strongest first. Dismissed pairs (`assetId:recallId`) are left out.
 * Only the first match per item and recall is kept.
 */
export function matchRecalls(
  assets: readonly Asset[],
  recalls: readonly Recall[],
  dismissed: ReadonlySet<string> = new Set()
): RecallMatch[] {
  const matches: RecallMatch[] = [];
  for (const asset of assets) {
    if (asset.brand.trim() === '' && asset.modelNumber.trim() === '') continue;
    for (const recall of recalls) {
      if (dismissed.has(dismissKey(asset.id, recall.id))) continue;
      const match = matchOne(asset, recall);
      if (match) matches.push(match);
    }
  }
  return matches.sort(
    (a, b) =>
      Number(b.confidence === 'likely') - Number(a.confidence === 'likely') ||
      b.recall.date.localeCompare(a.recall.date) ||
      a.asset.name.localeCompare(b.asset.name)
  );
}

/** "Never checked", "Checked just now", "Checked 5h ago", "Checked 3d ago". */
export function describeChecked(checkedAt: number | null, now: number): string {
  if (checkedAt === null) return 'Never checked';
  const minutes = Math.max(0, Math.floor((now - checkedAt) / 60_000));
  if (minutes < 2) return 'Checked just now';
  if (minutes < 60) return `Checked ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `Checked ${hours}h ago`;
  return `Checked ${Math.floor(hours / 24)}d ago`;
}

export function dismissKey(assetId: string, recallId: string): string {
  return `${assetId}:${recallId}`;
}

/** The agency's name, with its country when that adds something ("OECD GlobalRecalls · KR"). */
export function agencyLabel(recall: Recall): string {
  const name = SOURCE_NAMES[recall.source];
  return recall.source === 'oecd' && recall.country ? `${name} · ${recall.country}` : name;
}
