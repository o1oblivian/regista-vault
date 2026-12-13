import type { AssetCategory } from '@/types/asset';

import type { CategorySlice } from '../types';

/** Categories named on the ribbon before the rest fold into "Other". */
export const RIBBON_NAMED_LIMIT = 4;

export type RibbonKey = AssetCategory | 'other';

export interface RibbonSegment {
  /** The category, or `other` for the folded remainder. */
  key: RibbonKey;
  /** Every category this segment stands for. One for a named segment, two or more for Other. */
  members: readonly AssetCategory[];
  count: number;
  /** Sum of purchase prices in whole currency units. */
  value: number;
  /** Whole-number share shown in text. Every segment together adds up to 100. */
  percent: number;
  /** Exact share of the total, 0 to 1. Drives the width, so the bar stays true when percents are rounded. */
  share: number;
}

/**
 * Turns the category breakdown into the ribbon: the largest categories by name, then one "Other".
 * A single leftover category stays named, because "Other" for one category says less than its own name.
 */
export function buildRibbon(breakdown: readonly CategorySlice[], namedLimit: number = RIBBON_NAMED_LIMIT): RibbonSegment[] {
  const total = breakdown.reduce((sum, slice) => sum + slice.value, 0);
  if (breakdown.length === 0 || total <= 0) return [];

  const named = breakdown.length <= namedLimit + 1 ? breakdown : breakdown.slice(0, namedLimit);
  const rest = breakdown.slice(named.length);

  const segments: RibbonSegment[] = named.map((slice) => ({
    key: slice.category,
    members: [slice.category],
    count: slice.count,
    value: slice.value,
    percent: slice.percent,
    share: slice.value / total,
  }));

  if (rest.length > 0) {
    const value = rest.reduce((sum, slice) => sum + slice.value, 0);
    segments.push({
      key: 'other',
      members: rest.map((slice) => slice.category),
      count: rest.reduce((sum, slice) => sum + slice.count, 0),
      value,
      percent: rest.reduce((sum, slice) => sum + slice.percent, 0),
      share: value / total,
    });
  }

  return segments;
}

/** The short line under the figure while a segment is in focus: "2 items · 61%". */
export function ribbonCaption(segment: RibbonSegment): string {
  if (segment.key === 'other') return `${segment.members.length} categories · ${segment.percent}%`;
  return `${segment.count} ${segment.count === 1 ? 'item' : 'items'} · ${segment.percent}%`;
}

/** One sentence for a screen reader: "Watches 61 percent, Bags 20 percent, Other 19 percent". */
export function ribbonSpokenSummary(segments: readonly RibbonSegment[], labelOf: (segment: RibbonSegment) => string): string {
  return segments.map((segment) => `${labelOf(segment)} ${segment.percent} percent`).join(', ');
}

export interface RibbonSpan {
  x: number;
  width: number;
}

/**
 * Places the segments across `width`, `gap` apart. A segment too small to see is held at `minWidth` and the
 * larger ones give up the difference in proportion, so the row still fills the width exactly.
 */
export function ribbonLayout(shares: readonly number[], width: number, gap: number, minWidth: number): RibbonSpan[] {
  const count = shares.length;
  if (count === 0 || width <= 0) return [];

  const room = Math.max(width - gap * (count - 1), 0);
  let widths: number[];

  if (minWidth * count >= room) {
    widths = shares.map(() => room / count);
  } else {
    const pinned = new Set<number>();
    widths = shares.map((share) => share * room);
    for (let pass = 0; pass < count; pass += 1) {
      const freeShare = shares.reduce((sum, share, index) => (pinned.has(index) ? sum : sum + share), 0);
      const freeRoom = room - pinned.size * minWidth;
      widths = shares.map((share, index) => (pinned.has(index) ? minWidth : freeShare > 0 ? (share / freeShare) * freeRoom : 0));
      const small = widths.flatMap((w, index) => (!pinned.has(index) && w < minWidth ? [index] : []));
      if (small.length === 0) break;
      for (const index of small) pinned.add(index);
    }
  }

  let x = 0;
  return widths.map((w) => {
    const span = { x, width: w };
    x += w + gap;
    return span;
  });
}

/** Which segment a horizontal position belongs to. A position in a gap goes to the nearer side; off either end clamps. */
export function segmentAt(spans: readonly RibbonSpan[], x: number): number {
  if (spans.length === 0) return -1;
  for (let index = 0; index < spans.length - 1; index += 1) {
    const current = spans[index];
    const next = spans[index + 1];
    const midpoint = (current.x + current.width + next.x) / 2;
    if (x < midpoint) return index;
  }
  return spans.length - 1;
}
