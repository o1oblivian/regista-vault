import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { applyPlan, fitWithin, planPolish } from './polish';

/** `count` pixels, each tone spread evenly between `low` and `high`, tinted by per-channel multipliers. */
function photo(low: number, high: number, tint: [number, number, number] = [1, 1, 1], count = 4000): number[] {
  const bytes: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const tone = low + ((high - low) * index) / (count - 1);
    bytes.push(Math.min(255, Math.round(tone * tint[0])), Math.min(255, Math.round(tone * tint[1])), Math.min(255, Math.round(tone * tint[2])), 255);
  }
  return bytes;
}

describe('planPolish', () => {
  it('stretches a dull, washed-out photo so it uses the full range', () => {
    const plan = planPolish(photo(90, 170));
    assert.ok(plan);
    assert.ok(plan.stretch > 1.3, `stretch ${plan.stretch}`);
    const [dark] = applyPlan(plan.matrix, [92, 92, 92]);
    const [light] = applyPlan(plan.matrix, [168, 168, 168]);
    assert.ok(dark < 70, `dark ${dark}`);
    assert.ok(light > 180, `light ${light}`);
  });

  it('lifts a dark photo', () => {
    const plan = planPolish(photo(5, 80));
    assert.ok(plan);
    assert.ok(plan.lift > 4, `lift ${plan.lift}`);
  });

  it('leaves a well-exposed neutral photo alone', () => {
    assert.equal(planPolish(photo(0, 255)), null);
  });

  it('pulls a yellow light cast back toward neutral, by no more than a tenth', () => {
    const plan = planPolish(photo(0, 255, [1, 1, 0.78]));
    assert.ok(plan);
    const [red, , blue] = plan.gains;
    assert.ok(blue > 1.02, `blue ${blue}`);
    assert.ok(red < 1, `red ${red}`);
    for (const gain of plan.gains) assert.ok(gain >= 0.9 && gain <= 1.1);
  });

  it('never stretches beyond 1.7 times, however narrow the range', () => {
    const plan = planPolish(photo(120, 150));
    assert.ok(plan === null || plan.stretch <= 1.7);
  });

  it('gives up on a flat colour, a blank frame, or too few pixels', () => {
    assert.equal(planPolish(photo(128, 128)), null);
    assert.equal(planPolish(photo(0, 255, [1, 1, 1], 10)), null);
    assert.equal(planPolish([]), null);
  });

  it('ignores see-through pixels when judging the tones', () => {
    const solid = photo(90, 170);
    const clear = Array.from({ length: 4000 }, (_, index) => (index % 4 === 3 ? 0 : 255));
    const plan = planPolish([...solid, ...clear]);
    assert.ok(plan);
    assert.ok(plan.stretch > 1.3);
  });

  it('makes a plan with a valid colour matrix', () => {
    const plan = planPolish(photo(90, 170));
    assert.ok(plan);
    assert.equal(plan.matrix.length, 20);
    assert.ok(plan.matrix.every(Number.isFinite));
    assert.deepEqual(plan.matrix.slice(15), [0, 0, 0, 1, 0], 'alpha is untouched');
  });

  it('keeps every corrected tone inside 0 to 255', () => {
    const plan = planPolish(photo(90, 170, [1, 0.95, 0.8]));
    assert.ok(plan);
    for (const tone of [0, 40, 128, 200, 255]) {
      for (const value of applyPlan(plan.matrix, [tone, tone, tone])) assert.ok(value >= 0 && value <= 255);
    }
  });
});

describe('fitWithin', () => {
  it('scales a large picture down to the longest edge', () => {
    assert.deepEqual(fitWithin(4000, 3000, 2048), { width: 2048, height: 1536 });
    assert.deepEqual(fitWithin(3000, 4000, 2048), { width: 1536, height: 2048 });
  });

  it('never enlarges, and copes with a missing size', () => {
    assert.deepEqual(fitWithin(800, 600, 2048), { width: 800, height: 600 });
    assert.deepEqual(fitWithin(0, 0, 2048), { width: 0, height: 0 });
  });
});
