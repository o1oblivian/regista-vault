import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  containBase,
  cropBounds,
  cropPixels,
  frameForAspect,
  hitCorner,
  isWholeImage,
  minCoverScale,
  pinchTransform,
  previewFrame,
  resizeFrame,
} from './cropFrame';

const stage = { width: 400, height: 700 };
const portrait = { width: 1080, height: 1920 };

describe('item photo crop frame', () => {
  const bounds = cropBounds(stage);

  it('gives a tall photo a tall window that uses most of the screen', () => {
    const frame = frameForAspect(bounds, 'original', portrait);
    assert.ok(frame.height > frame.width);
    assert.ok(frame.height > stage.height * 0.7);
    assert.ok(frame.width > stage.width * 0.8);
  });

  it('fits a 4:3 window to the screen instead of a thin strip', () => {
    const frame = frameForAspect(bounds, '4:3', portrait);
    assert.ok(Math.abs(frame.width / frame.height - 4 / 3) < 0.01);
    assert.ok(frame.height > 200);
    assert.ok(frame.width > stage.width * 0.8);
  });

  it('starts freeform from the photo shape', () => {
    const original = frameForAspect(bounds, 'original', portrait);
    const free = frameForAspect(bounds, 'free', portrait);
    assert.deepEqual(free, original);
  });

  it('exports the whole photo when the window matches it', () => {
    const frame = frameForAspect(bounds, 'original', portrait);
    const base = containBase(portrait, bounds);
    assert.equal(minCoverScale(portrait, frame, base), 1);
    const crop = cropPixels({ stage, image: portrait, frame, base, scale: 1, tx: 0, ty: 0 });
    assert.equal(crop.originX, 0);
    assert.equal(crop.originY, 0);
    assert.equal(crop.width, portrait.width);
    assert.equal(crop.height, portrait.height);
    assert.equal(isWholeImage(crop, portrait), true);
  });

  it('exports the middle band of a tall photo through a 4:3 window', () => {
    const frame = frameForAspect(bounds, '4:3', portrait);
    const base = containBase(portrait, bounds);
    const crop = cropPixels({ stage, image: portrait, frame, base, scale: 1, tx: 0, ty: 0 });
    assert.equal(crop.originX, 0);
    assert.equal(crop.width, portrait.width);
    assert.ok(crop.originY > 400);
    assert.ok(crop.height > 700);
    assert.ok(crop.originY + crop.height < portrait.height);
  });

  it('keeps the pinched point on the same pixel', () => {
    const box = { width: 200, height: 200 };
    const image = { width: 100, height: 100 };
    const frame = { x: 50, y: 50, width: 100, height: 100 };
    const next = pinchTransform({
      startScale: 1,
      startTx: 0,
      startTy: 0,
      factor: 2,
      focalX: 50,
      focalY: 100,
      stage: box,
      frame,
      image,
      base: 1,
      minScale: 1,
      maxScale: 5,
    });
    assert.equal(next.scale, 2);
    const displayW = image.width * next.scale;
    const left = box.width / 2 + next.tx - displayW / 2;
    assert.ok(Math.abs(left - 50) < 0.5);
  });

  it('moves a freeform corner and stays inside the stage', () => {
    const start = { x: 20, y: 20, width: 200, height: 200 };
    const bounds = { x: 0, y: 0, width: 400, height: 400 };
    const grown = resizeFrame(start, 'br', { x: 300, y: 280 }, bounds);
    assert.equal(grown.x, 20);
    assert.equal(grown.y, 20);
    assert.equal(grown.width, 280);
    assert.equal(grown.height, 260);
    const limited = resizeFrame(start, 'br', { x: 500, y: 500 }, bounds);
    assert.ok(limited.x + limited.width <= 400);
    assert.ok(limited.y + limited.height <= 400);
    assert.equal(hitCorner(20, 20, start), 'tl');
    assert.equal(hitCorner(120, 120, start), null);
  });

  it('shows a tall crop in full on the name step', () => {
    const tall = previewFrame(360, 9 / 16);
    assert.ok(tall);
    assert.ok(Math.abs(tall.height - 480) < 1);
    assert.ok(tall.width < 360);
    const wide = previewFrame(360, 4 / 3);
    assert.ok(wide);
    assert.equal(wide.width, 360);
    assert.ok(wide.height < 480);
  });
});
