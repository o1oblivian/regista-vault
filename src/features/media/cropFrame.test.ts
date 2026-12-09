import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  containBase,
  cropBounds,
  cropPixels,
  CROP_ASPECTS,
  frameForAspect,
  isWholeImage,
  layoutNumber,
  minCoverScale,
  pinchTransform,
  previewFrame,
} from './cropFrame';

const stage = { width: 400, height: 700 };
const portrait = { width: 1080, height: 1920 };

describe('item photo crop frame', () => {
  const bounds = cropBounds(stage);

  it('offers original, square, 4:3 and 3:4', () => {
    assert.deepEqual(
      CROP_ASPECTS.map((option) => option.id),
      ['original', 'square', '4:3', '3:4']
    );
  });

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

  it('stays finite when the photo size or pinch factor is missing', () => {
    const missing = frameForAspect(bounds, 'original', { width: Number.NaN, height: Number.NaN });
    assert.ok(missing.width > 0 && missing.height > 0);
    assert.equal(previewFrame(360, Number.NaN), null);
    assert.equal(previewFrame(Number.NaN, 4 / 3), null);
    assert.equal(layoutNumber(Number.NaN, 1), 1);
    const frame = frameForAspect(bounds, 'square', portrait);
    const crop = cropPixels({ stage, image: portrait, frame, base: Number.NaN, scale: Number.NaN, tx: Number.NaN, ty: Number.NaN });
    assert.equal(crop.width, portrait.width);
    assert.equal(crop.height, portrait.height);
    const pinched = pinchTransform({
      startScale: 1,
      startTx: 0,
      startTy: 0,
      factor: 0,
      focalX: Number.NaN,
      focalY: Number.NaN,
      stage,
      frame,
      image: portrait,
      base: containBase(portrait, bounds),
      minScale: 1,
      maxScale: 5,
    });
    assert.equal(pinched.scale, 1);
    assert.ok(Number.isFinite(pinched.tx));
    assert.ok(Number.isFinite(pinched.ty));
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
