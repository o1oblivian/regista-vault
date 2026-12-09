interface Candidate {
  url: string;
  width: number;
}

const LOGO = /(?:logo|icon|sprite|spacer|pixel|badge|placeholder|brandlogo|avatar)(?:[^a-z0-9]|$)/i;
const THUMB = /(?:thumb|thumbnail|small|tiny)/i;
const HIGH = /(?:high|large|original|zoom|full|packshot|front_)/i;

function scoreUrl(url: string, width: number): number {
  if (!/^https:\/\//i.test(url)) return -1;
  if (/\.svg(?:$|\?)/i.test(url) || LOGO.test(url)) return -1;
  let score = 10;
  if (THUMB.test(url)) score = 3;
  if (HIGH.test(url)) score += 15;
  const sized = url.match(/(\d{3,4})(?:x|_)(\d{3,4})/);
  const lone = url.match(/(\d{3,4})(?=\.(?:jpe?g|png|webp))/i);
  if (sized) score += Math.min(Number(sized[1]), Number(sized[2])) / 80;
  else if (lone) score += Math.min(Number(lone[1]), 2000) / 100;
  else if (!THUMB.test(url)) score += 12;
  if (width > 1) score += Math.min(width, 2400) / 40;
  return score;
}

function collect(value: unknown, into: Candidate[]): void {
  if (typeof value === 'string') {
    const url = value.trim();
    if (url) into.push({ url, width: 0 });
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collect(item, into);
    return;
  }
  if (!value || typeof value !== 'object') return;
  const record = value as Record<string, unknown>;
  const url = typeof record.url === 'string' ? record.url.trim() : typeof record.contentUrl === 'string' ? record.contentUrl.trim() : '';
  const widthValue = typeof record.width === 'number' ? record.width : Number(record.width);
  if (url) into.push({ url, width: Number.isFinite(widthValue) ? widthValue : 0 });
  for (const nested of Object.values(record)) {
    if (nested && typeof nested === 'object') collect(nested, into);
  }
}

/** The secure product image most likely to be a full shot. Logos, icons and http images are left out. */
export function bestHttpsImage(value: unknown): string | undefined {
  const candidates: Candidate[] = [];
  collect(value, candidates);
  let best: { url: string; score: number } | null = null;
  for (const candidate of candidates) {
    const score = scoreUrl(candidate.url, candidate.width);
    if (score <= 0) continue;
    if (!best || score > best.score) best = { url: candidate.url, score };
  }
  return best?.url;
}
