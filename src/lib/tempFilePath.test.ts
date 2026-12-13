import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isInsideFolder } from './tempFilePath';

const CACHE = 'file:///data/user/0/app/cache/';

describe('isInsideFolder', () => {
  it('is true for a file in the folder, with or without the trailing slash on the folder', () => {
    assert.equal(isInsideFolder(`${CACHE}Camera/abc.jpg`, CACHE), true);
    assert.equal(isInsideFolder(`${CACHE}Camera/abc.jpg`, CACHE.slice(0, -1)), true);
    assert.equal(isInsideFolder(`${CACHE}x.jpg`, CACHE), true);
  });

  it('is false for a photo the person kept, anywhere else', () => {
    assert.equal(isInsideFolder('file:///data/user/0/app/files/photos/abc.jpg', CACHE), false);
    assert.equal(isInsideFolder('content://media/external/images/1', CACHE), false);
    assert.equal(isInsideFolder('https://example.com/abc.jpg', CACHE), false);
  });

  it('is false for the folder itself and for a folder that only shares its name', () => {
    assert.equal(isInsideFolder(CACHE, CACHE), false);
    assert.equal(isInsideFolder(CACHE.slice(0, -1), CACHE), false);
    assert.equal(isInsideFolder('file:///data/user/0/app/cache-keep/abc.jpg', CACHE), false);
  });

  it('is false for a path that climbs out of the folder', () => {
    assert.equal(isInsideFolder(`${CACHE}../files/abc.jpg`, CACHE), false);
    assert.equal(isInsideFolder(`${CACHE}Camera/../../files/abc.jpg`, CACHE), false);
  });
});
