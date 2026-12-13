import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { COLLECTION_PLATE, PLATE_HEIGHT, PLATE_WIDTH, PRICE_TAG, TAG_HEIGHT, TAG_WIDTH } from './collectionArt';
import type { Point } from './strokeKit';

/** Reads the points back out of path text. */
function pointsOf(d: string): Point[] {
  return [...d.matchAll(/[ML](-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((match): Point => [Number(match[1]), Number(match[2])]);
}

/** The length of the lines in path text made of M and L commands. A move starts a new subpath and adds nothing. */
function drawnLength(d: string): number {
  let length = 0;
  let previous: Point | null = null;
  for (const match of d.matchAll(/([ML])(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) {
    const point: Point = [Number(match[2]), Number(match[3])];
    if (match[1] === 'L' && previous) length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
    previous = point;
  }
  return length;
}

const inkStrokes = () => [
  COLLECTION_PLATE.frame,
  COLLECTION_PLATE.frameInner,
  COLLECTION_PLATE.shelf,
  COLLECTION_PLATE.shelfShadow,
  COLLECTION_PLATE.ledger,
  COLLECTION_PLATE.total,
  ...COLLECTION_PLATE.pieces.flatMap((piece) => [piece.outline, piece.shade]),
];

describe('collection plate', () => {
  it('keeps every stroke inside the plate', () => {
    for (const stroke of inkStrokes()) {
      for (const [x, y] of pointsOf(stroke.d)) {
        assert.ok(x >= 0 && x <= PLATE_WIDTH && y >= 0 && y <= PLATE_HEIGHT, `(${x}, ${y}) is outside the plate`);
      }
    }
  });

  it('measures each stroke so it can be drawn on', () => {
    for (const stroke of inkStrokes()) {
      assert.ok(stroke.length > 0);
      assert.ok(Math.abs(stroke.length - drawnLength(stroke.d)) < 0.001);
    }
  });

  it('draws every window inside the drawing time and in order', () => {
    const windows = [
      COLLECTION_PLATE.frameWindow,
      COLLECTION_PLATE.frameInnerWindow,
      COLLECTION_PLATE.shelfWindow,
      COLLECTION_PLATE.shelfShadowWindow,
      COLLECTION_PLATE.ledgerWindow,
      COLLECTION_PLATE.totalWindow,
      COLLECTION_PLATE.labelWindow,
      ...COLLECTION_PLATE.pieces.flatMap((piece) => [piece.outlineWindow, piece.shadeWindow]),
    ];
    for (const window of windows) assert.ok(window.from >= 0 && window.to <= 1 && window.from < window.to);
  });

  it('puts the four pieces in a row, each with a tag tied on above it', () => {
    const pieces = COLLECTION_PLATE.pieces;
    assert.deepEqual(
      pieces.map((piece) => piece.id),
      ['watch', 'camera', 'bag', 'guitar']
    );
    const centres = pieces.map((piece) => piece.centreX);
    assert.deepEqual([...centres].sort((a, b) => a - b), centres, 'left to right, so the ledger ticks read in order');
    for (const piece of pieces) {
      const points = pointsOf(piece.outline.d);
      const xs = points.map(([x]) => x);
      const ys = points.map(([, y]) => y);
      assert.ok(piece.tagAt[0] >= Math.min(...xs) - 8 && piece.tagAt[0] <= Math.max(...xs) + 8, `${piece.id}: tag is beside the piece`);
      assert.ok(piece.tagAt[1] >= Math.min(...ys) - 8 && piece.tagAt[1] <= Math.max(...ys) + 8, `${piece.id}: tag is tied on the piece`);
      assert.ok(piece.tagAt[1] - TAG_HEIGHT >= 9, `${piece.id}: the tag stays inside the frame`);
    }
  });

  it('drops the tags one after another, after the pieces are drawn', () => {
    const delays = COLLECTION_PLATE.pieces.map((piece) => piece.tagDelayMs);
    assert.deepEqual([...delays].sort((a, b) => a - b), delays);
    assert.equal(new Set(delays).size, delays.length);
  });

  it('draws the price tag inside its own box', () => {
    for (const [x, y] of pointsOf(PRICE_TAG.d)) {
      assert.ok(x >= 0 && x <= TAG_WIDTH && y >= 0 && y <= TAG_HEIGHT);
    }
  });
});
