import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { imageExtension, imageMime, openStatus, shareStatus } from './listingExport';

describe('listing export', () => {
  it('keeps a real image extension and falls back to jpg', () => {
    assert.equal(imageExtension('file:///photos/side.PNG'), 'png');
    assert.equal(imageExtension('https://images.example/a.jpeg?w=80'), 'jpg');
    assert.equal(imageExtension('file:///photos/cover'), 'jpg');
    assert.equal(imageMime('file:///photos/side.png'), 'image/png');
    assert.equal(imageMime('file:///photos/cover'), 'image/jpeg');
  });

  it('keeps the share and open status short', () => {
    assert.equal(shareStatus(true), 'Copied listing text. Share sheet ready.');
    assert.equal(shareStatus(false), 'Share sheet ready.');
    assert.equal(openStatus(true), 'Copied listing text.');
    assert.equal(openStatus(false), 'The listing was not copied.');
  });
});
