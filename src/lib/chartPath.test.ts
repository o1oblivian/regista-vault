import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAreaPath, buildSmoothPath, polylineLength, type ChartPoint } from './chartPath';

/** Parses `C c1x,c1y c2x,c2y x,y` segments back out of a path built by `buildSmoothPath`. */
function controlYs(path: string): { c1: number; c2: number }[] {
  return [...path.matchAll(/C[\d.-]+,([\d.-]+) [\d.-]+,([\d.-]+) /g)].map((match) => ({
    c1: Number(match[1]),
    c2: Number(match[2]),
  }));
}

describe('buildSmoothPath', () => {
  it('is empty for no points and a lone move for one point', () => {
    assert.equal(buildSmoothPath([]), '');
    assert.equal(buildSmoothPath([{ x: 5, y: 7 }]), 'M5.00,7.00');
  });

  it('emits one cubic segment per gap between points', () => {
    const points: ChartPoint[] = [
      { x: 0, y: 100 },
      { x: 50, y: 60 },
      { x: 100, y: 10 },
    ];
    assert.equal(controlYs(buildSmoothPath(points)).length, 2);
  });

  it('never overshoots: control points stay between neighbouring y values', () => {
    // Sharp step then plateau: a naive spline would dip below the plateau.
    const points: ChartPoint[] = [
      { x: 0, y: 100 },
      { x: 10, y: 20 },
      { x: 20, y: 20 },
      { x: 90, y: 10 },
    ];
    const segments = controlYs(buildSmoothPath(points));
    segments.forEach(({ c1, c2 }, index) => {
      const low = Math.min(points[index].y, points[index + 1].y);
      const high = Math.max(points[index].y, points[index + 1].y);
      assert.ok(c1 >= low - 0.01 && c1 <= high + 0.01, `segment ${index} c1 ${c1} outside ${low}..${high}`);
      assert.ok(c2 >= low - 0.01 && c2 <= high + 0.01, `segment ${index} c2 ${c2} outside ${low}..${high}`);
    });
  });

  it('keeps a flat run perfectly flat', () => {
    const flat: ChartPoint[] = [
      { x: 0, y: 40 },
      { x: 30, y: 40 },
      { x: 60, y: 40 },
    ];
    for (const { c1, c2 } of controlYs(buildSmoothPath(flat))) {
      assert.equal(c1, 40);
      assert.equal(c2, 40);
    }
  });
});

describe('buildAreaPath', () => {
  it('closes the line down to the baseline', () => {
    const points: ChartPoint[] = [
      { x: 0, y: 10 },
      { x: 100, y: 5 },
    ];
    const area = buildAreaPath(buildSmoothPath(points), points, 120);
    assert.ok(area.endsWith('L100.00,120.00L0.00,120.00Z'));
  });

  it('is empty without points', () => {
    assert.equal(buildAreaPath('', [], 100), '');
  });
});

describe('polylineLength', () => {
  it('sums straight segments', () => {
    assert.equal(
      polylineLength([
        { x: 0, y: 0 },
        { x: 3, y: 4 },
        { x: 3, y: 10 },
      ]),
      11
    );
  });
});
