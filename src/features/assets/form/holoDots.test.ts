import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { borderFade, buildDotField, DOT_PITCH, DOT_RADIUS, dotGrid, FADE_DISTANCE, MAX_DOT_OPACITY, MIN_DOT_RADIUS } from './holoDots';

describe('borderFade', () => {
  it('is full strength everywhere but the outer band', () => {
    assert.equal(borderFade(160, 120, 320, 240), 1);
    assert.equal(borderFade(FADE_DISTANCE, 120, 320, 240), 1);
    assert.equal(borderFade(20, 20, 320, 240), 1);
  });

  it('thins to a quarter at the border and never to nothing', () => {
    assert.equal(borderFade(0, 120, 320, 240), 0.25);
    assert.equal(borderFade(160, 240, 320, 240), 0.25);
    assert.equal(borderFade(0, 0, 320, 240), 0.25);
  });

  it('only rises as it moves in from the border', () => {
    let last = 0;
    for (let x = 0; x <= FADE_DISTANCE; x += 1) {
      const fade = borderFade(x, 120, 320, 240);
      assert.ok(fade >= last, `x=${x}`);
      last = fade;
    }
  });

  it('follows the rectangle, so the corners are as strong as the middle of an edge', () => {
    assert.equal(borderFade(30, 30, 320, 240), borderFade(160, 30, 320, 240));
    assert.equal(borderFade(290, 210, 320, 240), 1);
  });

  it('is zero for a box with no size', () => {
    assert.equal(borderFade(0, 0, 0, 0), 0);
  });
});

describe('dotGrid', () => {
  const dots = dotGrid(320, 240);

  it('is a tight 4px mesh', () => {
    assert.equal(DOT_PITCH, 4);
    const y = dots[Math.floor(dots.length / 2)].y;
    const row = dots.filter((dot) => Math.abs(dot.y - y) < 0.001).sort((a, b) => a.x - b.x);
    assert.equal(row.length, 80);
    for (let i = 1; i < row.length; i += 1) assert.ok(Math.abs(row[i].x - row[i - 1].x - DOT_PITCH) < 0.001);
  });

  it('draws fine dots, 0.75 to 0.9 in radius', () => {
    assert.ok(DOT_RADIUS >= 0.75 && DOT_RADIUS <= 0.9);
    assert.ok(MIN_DOT_RADIUS >= 0.75);
    for (const dot of dots) assert.ok(dot.radius >= 0.75 && dot.radius <= 0.9, `r=${dot.radius}`);
    assert.equal(Math.max(...dots.map((dot) => dot.radius)), DOT_RADIUS);
  });

  it('fills the whole rectangle, corners included, with no oval cut out of it', () => {
    assert.equal(dots.length, 80 * 60);
    const xs = dots.map((dot) => dot.x);
    const ys = dots.map((dot) => dot.y);
    assert.ok(Math.min(...xs) < DOT_PITCH && Math.max(...xs) > 320 - DOT_PITCH);
    assert.ok(Math.min(...ys) < DOT_PITCH && Math.max(...ys) > 240 - DOT_PITCH);
    assert.ok(dots.some((dot) => dot.x < DOT_PITCH && dot.y < DOT_PITCH));
    assert.ok(dots.some((dot) => dot.x > 320 - DOT_PITCH && dot.y > 240 - DOT_PITCH));
  });

  it('thins only in a narrow band at the border', () => {
    const strong = dots.filter((dot) => dot.fade === 1).length;
    assert.ok(strong / dots.length > 0.8, `${strong} of ${dots.length}`);
    const corner = dots.find((dot) => dot.x < DOT_PITCH && dot.y < DOT_PITCH);
    assert.ok(corner && corner.fade < 0.4);
  });

  it('is symmetric', () => {
    const left = dots.filter((dot) => dot.x < 159.9).length;
    const right = dots.filter((dot) => dot.x > 160.1).length;
    assert.equal(left, right);
  });

  it('draws nothing for a box too small to hold a dot', () => {
    assert.deepEqual(dotGrid(3, 3), []);
    assert.deepEqual(dotGrid(0, 100), []);
  });
});

describe('buildDotField', () => {
  it('packs every dot into three compound paths, strongest first and never above 0.55', () => {
    const field = buildDotField(320, 240);
    assert.equal(field.count, dotGrid(320, 240).length);
    assert.equal(field.tiers.length, 3);
    const opacities = field.tiers.map((tier) => tier.opacity);
    assert.equal(opacities[0], MAX_DOT_OPACITY);
    assert.deepEqual(
      opacities,
      [...opacities].sort((a, b) => b - a)
    );
    assert.ok(opacities.every((opacity) => opacity <= 0.55 && opacity >= 0.2));
    for (const tier of field.tiers) assert.match(tier.d, /^M[\d.]+ [\d.]+a/);
  });

  it('puts nearly all the dots in the strongest tier', () => {
    const field = buildDotField(320, 240);
    const circles = (d: string) => d.match(/M/g)?.length ?? 0;
    assert.ok(circles(field.tiers[0].d) / field.count > 0.75);
  });

  it('has a circle in the path for each dot', () => {
    const field = buildDotField(120, 90);
    const arcs = field.tiers.reduce((sum, tier) => sum + (tier.d.match(/M/g)?.length ?? 0), 0);
    assert.equal(arcs, field.count);
  });

  it('is empty for a box with no room', () => {
    assert.deepEqual(buildDotField(2, 2), { tiers: [], count: 0 });
  });
});
