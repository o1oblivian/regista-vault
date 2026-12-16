/**
 * "6 items" above the list: the owner's own items. Sample items are not counted as items. While they are the only
 * thing on screen, the label says "Preview", which fits the toolbar, instead of "0 items" under a sample total.
 */
export function itemCountLabel(own: number): string {
  return `${own} ${own === 1 ? 'item' : 'items'}`;
}

/** The list count during a sample preview. Short on purpose: the toolbar uppercases it and tracks the letters out. */
export const SAMPLE_PREVIEW_COUNT = 'Preview';
