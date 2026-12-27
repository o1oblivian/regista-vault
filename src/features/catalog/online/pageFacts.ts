import { cleanText } from '@/lib/htmlText';
import { guardBrand } from '@/features/capture/autofill/fieldGuards';

import { cleanPageDetails } from './pageImage';
import { bestHttpsImage } from './productImage';
import { looksLikeLocator, productTitleParts, tidy } from './textClean';

/** What a fetched page actually stated. Missing fields were not on the page. */
export interface PageFacts {
  name?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  /** Image from a Product node. A page preview is `previewImage` and is not a product photo. */
  imageUrl?: string;
  /** A short product description from structured data. */
  description?: string;
  /** A price the page printed for the product. Absent when the page did not state one. */
  price?: string;
  previewImage?: string;
  /** True when a Product node was present, so the fields are the product rather than the page chrome. */
  fromProduct: boolean;
  specs: { key: string; value: string }[];
  setupSteps: string[];
  /** A manual or setup PDF the page linked, when the link itself says so. */
  manualUrl?: string;
}

const MAX_SPECS = 12;
const MAX_STEPS = 8;
const WEAK_TITLE = /^(home|welcome|login|log in|sign in|cart|search|untitled|register|registration|support)$/i;

function text(value: unknown): string {
  return typeof value === 'string' ? tidy(cleanText(value)) : '';
}

function money(value: unknown): string | undefined {
  const raw = typeof value === 'number' && Number.isFinite(value) ? String(value) : text(value);
  if (raw === '') return undefined;
  const match = raw.replace(/,/g, '').match(/^(?:aud|usd|eur|gbp|\$|€|£)?\s*(\d+(?:\.\d{1,2})?)(?:\s*(?:aud|usd|eur|gbp))?$/i);
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return undefined;
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

function offerPrice(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = offerPrice(item);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof value === 'number' || typeof value === 'string') return money(value);
  if (!value || typeof value !== 'object') return undefined;
  const record = value as Record<string, unknown>;
  return money(record.price) ?? money(record.lowPrice) ?? offerPrice(record.priceSpecification);
}

function weakTitle(title: string): boolean {
  return WEAK_TITLE.test(title) || /^register\b/i.test(title) || looksLikeLocator(title);
}

function typesOf(value: unknown): string[] {
  if (typeof value === 'string') return [value.toLowerCase()];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string').map((item) => item.toLowerCase());
}

function brandName(value: unknown): string {
  if (typeof value === 'string') return text(value);
  if (!value || typeof value !== 'object') return '';
  return text((value as { name?: unknown }).name);
}

function addSpec(facts: PageFacts, key: string, value: string): void {
  const name = key.trim();
  const detail = value.trim();
  if (name === '' || detail === '' || name.startsWith('@') || name.length > 40 || detail.length > 200) return;
  if (facts.specs.length >= MAX_SPECS) return;
  if (facts.specs.some((row) => row.key.toLowerCase() === name.toLowerCase())) return;
  facts.specs.push({ key: name, value: detail });
}

function addStep(facts: PageFacts, raw: string): void {
  const step = raw.trim().replace(/^\d+[.)]\s*/, '');
  if (step === '' || step.length > 240 || facts.setupSteps.length >= MAX_STEPS || facts.setupSteps.includes(step)) return;
  facts.setupSteps.push(step);
}

function readProperties(facts: PageFacts, value: unknown): void {
  if (!Array.isArray(value)) return;
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const amount = text(row.value);
    const unit = text(row.unitText);
    const detail = amount && unit && !amount.includes(unit) ? `${amount} ${unit}` : amount || unit;
    addSpec(facts, text(row.name ?? row.propertyID), detail);
  }
}

function readSteps(facts: PageFacts, value: unknown): void {
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
  for (const item of list) {
    if (typeof item === 'string') addStep(facts, item);
    else if (item && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      addStep(facts, text(row.text) || text(row.name));
      if (row.itemListElement) readSteps(facts, row.itemListElement);
    }
  }
}

function absorb(facts: PageFacts, node: unknown): void {
  if (Array.isArray(node)) {
    for (const item of node) absorb(facts, item);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const record = node as Record<string, unknown>;
  if (record['@graph']) absorb(facts, record['@graph']);

  const types = typesOf(record['@type']);
  if (types.some((type) => type === 'product' || type.endsWith('product'))) {
    facts.fromProduct = true;
    const named = productTitleParts(text(record.name));
    if (named.title && !facts.name) facts.name = named.title;
    if (named.size) addSpec(facts, 'Size', named.size);
    const price = offerPrice(record.offers);
    if (price && !facts.price) facts.price = price;
    const brand = guardBrand(brandName(record.brand)) || guardBrand(brandName(record.manufacturer));
    if (brand && !facts.brand) facts.brand = brand;
    const model = text(record.model) || text(record.mpn) || text(record.sku);
    if (model && !facts.model) facts.model = model;
    const serial = text(record.serialNumber);
    if (serial && !facts.serialNumber) facts.serialNumber = serial;
    const described = text(record.description);
    if (described && !facts.description) facts.description = described.length > 240 ? `${described.slice(0, 237).trimEnd()}...` : described;
    const image = bestHttpsImage([facts.imageUrl, record.image]);
    if (image) facts.imageUrl = image;
    readProperties(facts, record.additionalProperty);
  }
  if (types.some((type) => type === 'howto' || type === 'howtostep' || type === 'howtodirection')) {
    if (record.step) readSteps(facts, record.step);
    else if (record.itemListElement) readSteps(facts, record.itemListElement);
    else addStep(facts, text(record.text));
  }
}

/**
 * The content of a meta tag. The value runs to the quote that opened it, so an apostrophe inside a double-quoted
 * title ("Men's Progrid") is part of the title and does not cut it short. Entities are decoded.
 */
function metaContent(html: string, key: string): string | undefined {
  const wanted = key.toLowerCase();
  for (const tag of html.match(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi) ?? []) {
    const named = /\b(?:property|name)\s*=\s*(["'])(.*?)\1/i.exec(tag);
    if (named?.[2]?.toLowerCase() !== wanted) continue;
    const value = cleanText(/\bcontent\s*=\s*(["'])([\s\S]*?)\1/i.exec(tag)?.[2] ?? '');
    if (value !== '') return value;
  }
  return undefined;
}

/**
 * Reads product fields from JSON-LD, a JSON body, or product meta tags.
 * Ordinary page text is ignored, so a marketing paragraph never becomes a spec or a setup step.
 */
export function parsePageFacts(body: string): PageFacts {
  const facts: PageFacts = { specs: [], setupSteps: [], fromProduct: false };
  const trimmed = body.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      absorb(facts, JSON.parse(trimmed) as unknown);
    } catch {
      // Not JSON. HTML below may still carry a script block.
    }
  }

  for (const match of body.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      absorb(facts, JSON.parse(match[1] ?? '') as unknown);
    } catch {
      // A broken script is skipped. The next block can still be read.
    }
  }

  if (!facts.name) {
    const title = metaContent(body, 'og:title') || headingText(body);
    const named = title ? productTitleParts(tidy(title)) : { title: '' };
    const cleaned = title ? cleanPageDetails({ name: title, brand: facts.brand, model: facts.model }) : undefined;
    const nextName = cleaned?.name || named.title;
    if (nextName && !weakTitle(nextName)) facts.name = nextName;
    if (!facts.model && cleaned?.model) facts.model = cleaned.model;
    if (named.size) addSpec(facts, 'Size', named.size);
  }
  if (!facts.price) {
    const amount = metaContent(body, 'product:price:amount') ?? metaContent(body, 'og:price:amount');
    const parsed = amount ? money(amount) : undefined;
    if (parsed) facts.price = parsed;
  }
  if (!facts.brand) {
    const brand = metaContent(body, 'product:brand') || metaContent(body, 'og:site_name');
    const guarded = brand && !looksLikeLocator(brand) ? guardBrand(tidy(brand)) : undefined;
    if (guarded) facts.brand = guarded;
  }
  if (!facts.model) {
    const model = metaContent(body, 'product:mfr_part_no') ?? metaContent(body, 'product:retailer_item_id');
    if (model) facts.model = tidy(model);
  }
  if (!facts.description) {
    const described = metaContent(body, 'og:description');
    const cleaned = described ? tidy(described) : '';
    if (cleaned && !looksLikeLocator(cleaned)) {
      facts.description = cleaned.length > 240 ? `${cleaned.slice(0, 237).trimEnd()}...` : cleaned;
    }
  }
  const preview = bestHttpsImage(metaContent(body, 'og:image'));
  if (preview) facts.previewImage = preview;
  if (!facts.manualUrl) facts.manualUrl = manualLink(body);
  return facts;
}

function headingText(html: string): string {
  const match = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  if (!match?.[1]) return '';
  return tidy(match[1].replace(/<[^>]+>/g, ' '));
}

/** A linked PDF whose address or label is a manual or a setup guide. Other files are left alone. */
function manualLink(html: string): string | undefined {
  const pattern = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(pattern)) {
    const href = (match[1] ?? '').trim();
    const label = (match[2] ?? '').replace(/<[^>]+>/g, ' ');
    if (/manual|set-?up|instruction|user.?guide|quick.?start/i.test(`${href} ${label}`)) return href;
  }
  return undefined;
}
