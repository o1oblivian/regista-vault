import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';
import type { AssetCategory } from '@/types/asset';

import { buildRibbon, ribbonCaption, ribbonLayout, ribbonSpokenSummary, segmentAt } from './allocationRibbon';
import { computeCategoryBreakdown } from './categoryBreakdown';

function breakdownOf(entries: readonly [AssetCategory, number][]) {
  return computeCategoryBreakdown(entries.map(([category, purchasePrice]) => makeAsset({ category, purchasePrice })));
}

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

describe('buildRibbon', () => {
  it('is empty when there is nothing to show', () => {
    assert.deepEqual(buildRibbon([]), []);
    assert.deepEqual(buildRibbon(breakdownOf([['watches', 0]])), []);
  });

  it('shows one category as a single full segment', () => {
    const [only, ...rest] = buildRibbon(breakdownOf([['watches', 1200]]));
    assert.equal(rest.length, 0);
    assert.equal(only.key, 'watches');
    assert.equal(only.share, 1);
    assert.equal(only.percent, 100);
  });

  it('names every category up to one past the limit instead of folding a single one into Other', () => {
    const segments = buildRibbon(
      breakdownOf([
        ['watches', 500],
        ['bags', 400],
        ['tech', 300],
        ['audio', 200],
        ['cameras', 100],
      ]),
    );
    assert.deepEqual(
      segments.map((segment) => segment.key),
      ['watches', 'bags', 'tech', 'audio', 'cameras'],
    );
  });

  it('folds the smallest categories into one Other once there are two or more left over', () => {
    const segments = buildRibbon(
      breakdownOf([
        ['watches', 600],
        ['bags', 500],
        ['tech', 400],
        ['audio', 300],
        ['cameras', 200],
        ['gaming', 100],
      ]),
    );
    assert.deepEqual(
      segments.map((segment) => segment.key),
      ['watches', 'bags', 'tech', 'audio', 'other'],
    );
    const other = segments[4];
    assert.deepEqual([...other.members].sort(), ['cameras', 'gaming']);
    assert.equal(other.count, 2);
    assert.equal(other.value, 300);
  });

  it('keeps whole-number percents adding up to 100 and exact shares adding up to 1', () => {
    const segments = buildRibbon(
      breakdownOf([
        ['watches', 100],
        ['bags', 100],
        ['tech', 100],
        ['audio', 100],
        ['cameras', 100],
        ['gaming', 100],
        ['outdoor', 100],
      ]),
    );
    assert.equal(total(segments.map((segment) => segment.percent)), 100);
    assert.ok(Math.abs(total(segments.map((segment) => segment.share)) - 1) < 1e-9);
  });
});

describe('ribbonCaption', () => {
  it('counts the items in a named segment', () => {
    const [watches, bags] = buildRibbon(
      breakdownOf([
        ['watches', 400],
        ['watches', 500],
        ['bags', 100],
      ]),
    );
    assert.equal(ribbonCaption(watches), '2 items · 90%');
    assert.equal(ribbonCaption(bags), '1 item · 10%');
  });

  it('counts the categories folded into Other', () => {
    const other = buildRibbon(
      breakdownOf([
        ['watches', 600],
        ['bags', 500],
        ['tech', 400],
        ['audio', 300],
        ['cameras', 200],
        ['gaming', 100],
      ]),
    )[4];
    assert.equal(ribbonCaption(other), '2 categories · 14%');
  });
});

describe('ribbonSpokenSummary', () => {
  it('reads each segment with its share', () => {
    const segments = buildRibbon(
      breakdownOf([
        ['watches', 750],
        ['bags', 250],
      ]),
    );
    assert.equal(ribbonSpokenSummary(segments, (segment) => segment.key), 'watches 75 percent, bags 25 percent');
  });
});

describe('ribbonLayout', () => {
  it('is empty without segments or width', () => {
    assert.deepEqual(ribbonLayout([], 300, 2, 6), []);
    assert.deepEqual(ribbonLayout([1], 0, 2, 6), []);
  });

  it('fills the whole width with one segment', () => {
    assert.deepEqual(ribbonLayout([1], 320, 2, 6), [{ x: 0, width: 320 }]);
  });

  it('spans the width exactly, gaps included', () => {
    const spans = ribbonLayout([0.5, 0.3, 0.2], 300, 2, 6);
    const last = spans[spans.length - 1];
    assert.ok(Math.abs(last.x + last.width - 300) < 1e-9);
    assert.equal(spans[1].x, spans[0].width + 2);
  });

  it('holds a tiny segment at the minimum width and takes the difference from the larger ones', () => {
    const spans = ribbonLayout([0.7, 0.29, 0.01], 300, 2, 8);
    assert.equal(spans[2].width, 8);
    const last = spans[2];
    assert.ok(Math.abs(last.x + last.width - 300) < 1e-9);
    assert.ok(spans[0].width > spans[1].width);
  });

  it('falls back to equal widths when the minimum cannot fit', () => {
    const spans = ribbonLayout([0.9, 0.05, 0.05], 30, 2, 20);
    assert.equal(spans[0].width, spans[1].width);
    assert.equal(spans[1].width, spans[2].width);
  });
});

describe('segmentAt', () => {
  const spans = ribbonLayout([0.5, 0.3, 0.2], 300, 2, 6);

  it('returns -1 with no segments', () => {
    assert.equal(segmentAt([], 10), -1);
  });

  it('finds the segment under a position', () => {
    assert.equal(segmentAt(spans, 10), 0);
    assert.equal(segmentAt(spans, spans[1].x + spans[1].width / 2), 1);
    assert.equal(segmentAt(spans, spans[2].x + 1), 2);
  });

  it('sends a position in a gap to the nearer side', () => {
    const gapStart = spans[0].x + spans[0].width;
    assert.equal(segmentAt(spans, gapStart + 0.4), 0);
    assert.equal(segmentAt(spans, gapStart + 1.6), 1);
  });

  it('clamps off either end', () => {
    assert.equal(segmentAt(spans, -40), 0);
    assert.equal(segmentAt(spans, 900), 2);
  });
});
