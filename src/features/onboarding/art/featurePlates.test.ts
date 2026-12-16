import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PLATE_HEIGHT, PLATE_WIDTH } from './collectionArt';
import { RECEIPT_PLATE } from './receiptPlate';
import { RECORD_PLATE } from './recordPlate';
import type { Point } from './strokeKit';

function pointsOf(d: string): Point[] {
  return [...d.matchAll(/[ML](-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((match): Point => [Number(match[1]), Number(match[2])]);
}

describe('the receipt and record plates', () => {
  for (const plate of [RECEIPT_PLATE, RECORD_PLATE]) {
    it(`keeps ${plate.caption} inside the plate and gives every stroke a length`, () => {
      assert.ok(plate.marks.length > 0);
      assert.ok(plate.stamps.length > 0);
      for (const mark of plate.marks) {
        assert.ok(mark.stroke.length > 0);
        assert.ok(mark.window.from >= 0 && mark.window.to <= 1 && mark.window.from < mark.window.to);
        for (const [x, y] of pointsOf(mark.stroke.d)) {
          assert.ok(x >= 0 && x <= PLATE_WIDTH && y >= 0 && y <= PLATE_HEIGHT, `(${x}, ${y}) is outside the plate`);
        }
      }
      const delays = plate.stamps.map((stamp) => stamp.delayMs);
      assert.deepEqual([...delays].sort((a, b) => a - b), delays);
      for (const stamp of plate.stamps) {
        assert.ok(stamp.x >= 0 && stamp.x <= PLATE_WIDTH && stamp.y >= 0 && stamp.y <= PLATE_HEIGHT);
        assert.ok(stamp.word.trim().length > 0);
      }
    });
  }

  it('stamps the receipt with the store, the date and the total', () => {
    assert.deepEqual(
      RECEIPT_PLATE.stamps.map((stamp) => stamp.word),
      ['Store', 'Date', 'Total']
    );
    assert.equal(RECEIPT_PLATE.stamps.find((stamp) => stamp.word === 'Total')?.red, true);
  });

  it('stamps the record with an insurer and a buyer', () => {
    assert.deepEqual(
      RECORD_PLATE.stamps.map((stamp) => stamp.word),
      ['Insurer', 'Buyer']
    );
  });
});
