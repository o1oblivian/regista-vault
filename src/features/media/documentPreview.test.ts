import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { previewKind } from './documentPreview';

describe('previewKind', () => {
  it('treats png, jpg and webp as images, including a query string', () => {
    assert.equal(previewKind('file:///receipts/m.jpg'), 'image');
    assert.equal(previewKind('file:///card.PNG'), 'image');
    assert.equal(previewKind('https://cdn.example/photo.webp?w=800'), 'image');
    assert.equal(previewKind('file:///shot', 'image/jpeg'), 'image');
  });

  it('treats a photo saved without an extension as an image', () => {
    assert.equal(previewKind('file:///receipts/m_1.bin'), 'image');
    assert.equal(previewKind('file:///receipts/m_1', 'application/octet-stream'), 'image');
  });

  it('treats a pdf by mime or by name', () => {
    assert.equal(previewKind('file:///invoice.pdf', 'application/octet-stream'), 'pdf');
    assert.equal(previewKind('file:///invoice.bin', 'application/pdf'), 'pdf');
  });

  it('distinguishes a missing file from one it cannot draw', () => {
    assert.equal(previewKind(''), 'missing');
    assert.equal(previewKind('   '), 'missing');
    assert.equal(previewKind('file:///notes.txt', 'text/plain'), 'other');
  });
});
