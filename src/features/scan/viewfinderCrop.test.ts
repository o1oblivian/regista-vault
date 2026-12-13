import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { viewfinderCrop } from './viewfinderCrop';

describe('viewfinderCrop', () => {
  it('maps the centered scan window onto a photo the preview fills', () => {
    // Same shape as the screen, so the window is a square in the middle of the photo.
    const crop = viewfinderCrop({ width: 1024, height: 2048 }, { width: 256, height: 512 }, 128);
    assert.deepEqual(crop, { originX: 256, originY: 768, width: 512, height: 512 });
  });

  it('drops the sides of a wider photo, which the preview crops off', () => {
    const crop = viewfinderCrop({ width: 4000, height: 3000 }, { width: 400, height: 800 }, 200);
    assert.ok(crop);
    assert.ok(crop.originX > 0);
    assert.equal(crop.width, crop.height);
    assert.ok(crop.originX + crop.width <= 4000);
    assert.ok(crop.originY + crop.height <= 3000);
  });

  it('returns null when a size is missing, so the caller reads the whole photo', () => {
    assert.equal(viewfinderCrop({ width: 0, height: 4000 }, { width: 400, height: 800 }, 200), null);
    assert.equal(viewfinderCrop({ width: 3000, height: 4000 }, { width: 400, height: 800 }, 0), null);
  });
});
