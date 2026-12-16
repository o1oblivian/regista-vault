import type { DrawWindow } from './collectionArt';
import { createPen, joinStrokes, type Stroke } from './strokeKit';

/**
 * Plate II: a receipt drawing itself, then the three things a receipt can fill in. The lines are the paper. The
 * words are stamped on afterwards.
 */
const during = (from: number, to: number): DrawWindow => ({ from, to });

const pen = createPen(11, 0.28);

const paper = pen.rect(78, 18, 144, 164);
const rules = joinStrokes(
  pen.line(94, 52, 206, 52),
  pen.line(94, 86, 188, 86),
  pen.line(94, 116, 176, 116),
  pen.line(94, 146, 206, 146)
);
const total = pen.line(94, 152, 206, 152);
const bars = joinStrokes(
  ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((index) => pen.line(98 + index * 10, 158, 98 + index * 10, 170))
);

export interface PlateMark {
  readonly stroke: Stroke;
  readonly window: DrawWindow;
  readonly red?: boolean;
  readonly width?: number;
}

export interface PlateStamp {
  readonly word: string;
  readonly x: number;
  readonly y: number;
  readonly delayMs: number;
  readonly red?: boolean;
}

export interface FeaturePlate {
  readonly caption: string;
  readonly marks: readonly PlateMark[];
  readonly stamps: readonly PlateStamp[];
}

export const RECEIPT_PLATE: FeaturePlate = {
  caption: 'A receipt',
  marks: [
    { stroke: paper, window: during(0.04, 0.42), width: 1.4 },
    { stroke: rules, window: during(0.42, 0.72), width: 0.9 },
    { stroke: bars, window: during(0.7, 0.86), width: 1.1 },
    { stroke: total, window: during(0.84, 0.96), red: true, width: 1.5 },
  ],
  stamps: [
    { word: 'Store', x: 94, y: 58, delayMs: 1100 },
    { word: 'Date', x: 94, y: 92, delayMs: 1350 },
    { word: 'Total', x: 94, y: 122, delayMs: 1600, red: true },
  ],
};
