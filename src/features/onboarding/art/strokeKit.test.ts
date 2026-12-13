import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createPen, joinStrokes, type Point } from './strokeKit';

/** Reads the points back out of path text, so a stroke's reported length can be checked against what it draws. */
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

describe('stroke kit', () => {
  it('draws a straight line with exact ends and the right length when the pen does not wobble', () => {
    const stroke = createPen(1, 0).line(10, 20, 10, 80);
    const points = pointsOf(stroke.d);
    assert.deepEqual(points[0], [10, 20]);
    assert.deepEqual(points[points.length - 1], [10, 80]);
    assert.ok(Math.abs(stroke.length - 60) < 0.2);
  });

  it('keeps the ends of a wobbling line exactly where they were asked to be', () => {
    const stroke = createPen(5, 0.6).line(5, 5, 95, 45);
    const points = pointsOf(stroke.d);
    assert.deepEqual(points[0], [5, 5]);
    assert.deepEqual(points[points.length - 1], [95, 45]);
    assert.ok(points.length > 3, 'a long line is cut into pieces so it can wander');
  });

  it('closes a rectangle back on its first corner', () => {
    const stroke = createPen(2, 0).rect(10, 10, 40, 20);
    const points = pointsOf(stroke.d);
    assert.deepEqual(points[0], points[points.length - 1]);
    assert.ok(Math.abs(stroke.length - 120) < 0.5);
  });

  it('draws a circle close to the true circumference and closes it', () => {
    const stroke = createPen(3, 0).circle(50, 50, 20);
    const points = pointsOf(stroke.d);
    assert.deepEqual(points[0], points[points.length - 1]);
    assert.ok(Math.abs(stroke.length - 2 * Math.PI * 20) / (2 * Math.PI * 20) < 0.01);
  });

  it('starts and ends a curve on the points it was given', () => {
    const stroke = createPen(4, 0.5).curve([10, 90], [10, 10], [90, 10], [90, 90]);
    const points = pointsOf(stroke.d);
    assert.deepEqual(points[0], [10, 90]);
    assert.deepEqual(points[points.length - 1], [90, 90]);
  });

  it('draws the same thing for the same seed and something else for another seed', () => {
    const first = createPen(9).line(0, 0, 100, 0).d;
    assert.equal(createPen(9).line(0, 0, 100, 0).d, first);
    assert.notEqual(createPen(10).line(0, 0, 100, 0).d, first);
  });

  it('reports a length that matches the lines it draws', () => {
    const pen = createPen(6);
    const strokes = [pen.line(0, 0, 70, 30), pen.circle(40, 40, 12), pen.curve([0, 0], [20, 60], [60, 60], [80, 0]), pen.rect(5, 5, 30, 18)];
    for (const stroke of strokes) assert.ok(Math.abs(stroke.length - drawnLength(stroke.d)) < 0.001);
  });

  it('adds nothing for the jump between joined strokes', () => {
    const pen = createPen(8, 0);
    const joined = joinStrokes(pen.line(0, 0, 10, 0), pen.line(500, 500, 510, 500));
    assert.ok(Math.abs(joined.length - 20) < 0.2);
    assert.ok(Math.abs(joined.length - drawnLength(joined.d)) < 0.001);
    assert.equal(joined.d.split('M').length - 1, 2);
  });
});
