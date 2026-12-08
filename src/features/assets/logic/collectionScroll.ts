import type { Asset } from '@/types/asset';

export type CollectionView = 'list' | 'tiles';

/** One grid row. A short last row holds a single item. */
export interface TilePair {
  id: string;
  assets: readonly Asset[];
}

/**
 * AssetCard's row: 10pt padding, a 36pt thumbnail, 10pt padding, and the hairline rule.
 * Used when a row has not been measured yet.
 */
export const LIST_ROW_HEIGHT = 57;

/**
 * AssetTile's block: the 0.82 photo, one title line, the price, the proof line, and the row's bottom gap.
 * Width is the tile, not the screen.
 */
export function tileRowHeight(tileWidth: number): number {
  const photo = Math.round(tileWidth * 0.82);
  const captionAndGap = 8 + 17 + 2 + 16 + 2 + 15 + 2 + 10;
  return photo + captionAndGap;
}

/** Grid rows of two. The list stays a single column so the column count never has to change. */
export function tilePairs(assets: readonly Asset[]): TilePair[] {
  const pairs: TilePair[] = [];
  for (let index = 0; index < assets.length; index += 2) {
    const left = assets[index];
    const right = assets[index + 1];
    pairs.push(right ? { id: `${left.id}:${right.id}`, assets: [left, right] } : { id: left.id, assets: [left] });
  }
  return pairs;
}

export interface ScrollMapInput {
  offset: number;
  headerHeight: number;
  from: CollectionView;
  to: CollectionView;
  listRowHeight: number;
  tileRowHeight: number;
}

/**
 * Maps a scroll offset from list rows to tile rows, or back. The header is the same height in both,
 * so an offset still inside it is kept. Past the header, the distance is scaled by how tall each row is.
 */
export function mapCollectionScroll(input: ScrollMapInput): number {
  const offset = Math.max(0, input.offset);
  if (input.from === input.to) return offset;
  const header = Math.max(0, input.headerHeight);
  if (offset <= header) return offset;

  const into = offset - header;
  const listRow = Math.max(input.listRowHeight, 1);
  const tileRow = Math.max(input.tileRowHeight, 1);
  const mapped = input.from === 'list' ? (into / listRow / 2) * tileRow : (into / tileRow) * 2 * listRow;
  return Math.round(header + mapped);
}
