/**
 * Puts text that sits side by side back on one line. A label is often a table: "SERIAL NO." in one cell and the
 * number in the cell beside it. A text reader returns the two cells as separate lines, in whatever order it found
 * them, so the keyword and its value end up apart. Here each line's position is used to join the lines that share a
 * row, left to right, so "SERIAL NO. F2LXK1V9QH" reads the way it looks.
 *
 * Only lines that overlap vertically and do not overlap sideways are joined. Tilted text is left as it came, and
 * where the reader gave no positions at all the caller keeps the reader's own text.
 */

export interface PositionedLine {
  text: string;
  frame?: { top: number; left: number; width: number; height: number };
}

export interface PositionedBlock {
  lines?: readonly PositionedLine[];
}

interface Box {
  text: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** How much of the shorter line's height must be shared for two lines to count as one row. */
const SHARED_HEIGHT = 0.6;
/** How much two lines may overlap sideways before they are taken for stacked, tilted lines rather than neighbours. */
const SIDEWAYS_OVERLAP = 0.2;

function boxOf(line: PositionedLine): Box | undefined {
  const frame = line.frame;
  const text = line.text.replace(/\s+/g, ' ').trim();
  if (!frame || text === '') return undefined;
  const { top, left, width, height } = frame;
  if (![top, left, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return undefined;
  return { text, top, bottom: top + height, left, right: left + width };
}

function sharedHeight(a: Box, b: Box): number {
  const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return overlap <= 0 ? 0 : overlap / Math.min(a.bottom - a.top, b.bottom - b.top);
}

function sidewaysOverlap(a: Box, b: Box): number {
  const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  return overlap <= 0 ? 0 : overlap / Math.min(a.right - a.left, b.right - b.left);
}

/**
 * The text of a read with side-by-side lines joined, or undefined when most lines have no position (the caller then
 * uses the reader's own text, so nothing is ever lost).
 */
export function textByRows(blocks: readonly PositionedBlock[] | undefined): string | undefined {
  const lines = (blocks ?? []).flatMap((block) => block.lines ?? []);
  const boxes = lines.map(boxOf).filter((box): box is Box => box !== undefined);
  const readable = lines.filter((line) => line.text.trim() !== '').length;
  if (boxes.length === 0 || boxes.length < readable * 0.8) return undefined;

  const ordered = [...boxes].sort((a, b) => a.top + a.bottom - (b.top + b.bottom));
  const rows: Box[][] = [];
  for (const box of ordered) {
    const row = rows[rows.length - 1];
    const joins =
      row !== undefined &&
      row.every((member) => sharedHeight(member, box) >= SHARED_HEIGHT && sidewaysOverlap(member, box) <= SIDEWAYS_OVERLAP);
    if (joins) row.push(box);
    else rows.push([box]);
  }
  return rows
    .map((row) =>
      [...row]
        .sort((a, b) => a.left - b.left)
        .map((box) => box.text)
        .join(' ')
    )
    .join('\n');
}
