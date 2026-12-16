import type { DrawWindow } from './collectionArt';
import type { FeaturePlate } from './receiptPlate';
import { createPen, joinStrokes } from './strokeKit';

/**
 * Plate III: two sheets, side by side. One is for an insurer and one is for a buyer. The records are the same,
 * so the drawings match, and a seal closes the one on the right.
 */
const during = (from: number, to: number): DrawWindow => ({ from, to });

const pen = createPen(19, 0.28);

function sheet(x: number, y: number) {
  return joinStrokes(
    pen.rect(x, y, 108, 148),
    pen.line(x + 14, y + 46, x + 94, y + 46),
    pen.line(x + 14, y + 64, x + 80, y + 64),
    pen.line(x + 14, y + 82, x + 88, y + 82),
    pen.rect(x + 14, y + 98, 36, 28)
  );
}

const left = sheet(24, 28);
const right = sheet(168, 28);
const seal = pen.circle(250, 148, 14);
const tick = pen.poly([
  [242, 148],
  [248, 154],
  [260, 140],
]);

export const RECORD_PLATE: FeaturePlate = {
  caption: 'A record',
  marks: [
    { stroke: left, window: during(0.04, 0.48), width: 1.2 },
    { stroke: right, window: during(0.28, 0.72), width: 1.2 },
    { stroke: seal, window: during(0.74, 0.9), red: true, width: 1.4 },
    { stroke: tick, window: during(0.88, 0.98), red: true, width: 1.4 },
  ],
  stamps: [
    { word: 'Insurer', x: 38, y: 40, delayMs: 1200 },
    { word: 'Buyer', x: 182, y: 40, delayMs: 1500 },
  ],
};
