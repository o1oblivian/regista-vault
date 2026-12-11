import assert from 'node:assert/strict';
import { test } from 'node:test';

import { imageKind } from './imageKind';

test('recognises the picture formats the app can crop', () => {
  assert.equal(imageKind(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])), 'jpg');
  assert.equal(imageKind(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'png');
  assert.equal(imageKind(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50])), 'webp');
});

test('refuses a web page, an animation, a vector and an empty body', () => {
  const bytes = (text: string) => Uint8Array.from(Array.from(text, (char) => char.charCodeAt(0)));
  assert.equal(imageKind(bytes('<!DOCTYPE html><html>')), null);
  assert.equal(imageKind(bytes('GIF89a....')), null);
  assert.equal(imageKind(bytes('<svg xmlns="http://www.w3.org/2000/svg">')), null);
  assert.equal(imageKind(new Uint8Array(0)), null);
  // A RIFF container that is not WebP (a WAV, say).
  assert.equal(imageKind(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45])), null);
});
