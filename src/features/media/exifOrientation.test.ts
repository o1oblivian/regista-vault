import assert from 'node:assert/strict';
import { test } from 'node:test';

import { exifOrientation } from './exifOrientation';

/** A minimal JPEG header: SOI, an APP0 block, then an EXIF block holding one orientation entry. */
function jpegWith(orientation: number, { little = true, otherTagFirst = false } = {}): Uint8Array {
  const u16 = (value: number) => (little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff]);
  const u32 = (value: number) =>
    little
      ? [value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff]
      : [(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];

  const entry = (tag: number, type: number, value: number) => [...u16(tag), ...u16(type), ...u32(1), ...u16(value), 0, 0];
  const entries = otherTagFirst
    ? [...entry(0x010f, 3, 7), ...entry(0x0112, 3, orientation)]
    : entry(0x0112, 3, orientation);
  const tiff = [...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8), ...u16(otherTagFirst ? 2 : 1), ...entries, ...u32(0)];
  const exif = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const app1Length = exif.length + 2;
  const app0 = [0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0];
  return Uint8Array.from([0xff, 0xd8, ...app0, 0xff, 0xe1, app1Length >> 8, app1Length & 0xff, ...exif, 0xff, 0xda, 0, 2, 0, 0]);
}

test('reads each of the eight orientations', () => {
  for (let value = 1; value <= 8; value += 1) {
    assert.equal(exifOrientation(jpegWith(value)), value);
  }
});

test('reads big-endian EXIF as well as little-endian', () => {
  assert.equal(exifOrientation(jpegWith(6, { little: false })), 6);
  assert.equal(exifOrientation(jpegWith(8, { little: false })), 8);
});

test('finds the tag when other tags come before it', () => {
  assert.equal(exifOrientation(jpegWith(3, { otherTagFirst: true })), 3);
});

test('a value out of range counts as upright', () => {
  assert.equal(exifOrientation(jpegWith(0)), 1);
  assert.equal(exifOrientation(jpegWith(9)), 1);
});

test('a JPEG with no EXIF block is upright', () => {
  const plain = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xda, 0, 2, 0, 0]);
  assert.equal(exifOrientation(plain), 1);
});

test('something that is not a JPEG is upright', () => {
  assert.equal(exifOrientation(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])), 1);
  assert.equal(exifOrientation(new Uint8Array(0)), 1);
});

test('a truncated or damaged header never throws', () => {
  const whole = jpegWith(6);
  for (let cut = 0; cut < whole.length; cut += 1) {
    assert.doesNotThrow(() => exifOrientation(whole.slice(0, cut)));
  }
  const garbage = Uint8Array.from({ length: 200 }, (_, index) => (index * 37 + 11) % 256);
  garbage[0] = 0xff;
  garbage[1] = 0xd8;
  assert.doesNotThrow(() => exifOrientation(garbage));
});
