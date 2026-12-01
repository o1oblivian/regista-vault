import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import { buildVerifyUrl, groupHash, imageMimeType, isoFromTimestamp, toHex } from './format';
import { buildHtml, type DossierContent } from './html';

const HASH = 'A'.repeat(32) + 'B'.repeat(32);

function content(overrides: Partial<DossierContent> = {}): DossierContent {
  return {
    asset: makeAsset({ name: 'Submariner', serialNumber: 'SN-123' }),
    maintenance: [],
    attachments: [],
    plateImage: null,
    generatedAt: new Date('2026-06-01T10:00:00Z'),
    dossierId: 'GOS-AAAAAAAAAA',
    verificationHash: HASH,
    verifyUrl: buildVerifyUrl('GOS-AAAAAAAAAA', HASH),
    ...overrides,
  };
}

describe('dossier format helpers', () => {
  it('builds a verify deep link that survives encoding', () => {
    const url = buildVerifyUrl('GOS-1', 'ABC');
    assert.equal(url, 'regista://verify?d=GOS-1&h=ABC');
    assert.equal(new URL(url).searchParams.get('h'), 'ABC');
  });

  it('groups a hash for printing without losing characters', () => {
    assert.equal(groupHash('ABCDEFGH', 3), 'ABC DEF GH');
    assert.equal(groupHash(HASH, 16).replaceAll(' ', ''), HASH);
  });

  it('hex-encodes bytes in upper case with leading zeros', () => {
    assert.equal(toHex(new Uint8Array([0, 15, 255]).buffer), '000FFF');
  });

  it('picks an image MIME type from the extension, defaulting to JPEG', () => {
    assert.equal(imageMimeType('file:///a/b.PNG'), 'image/png');
    assert.equal(imageMimeType('file:///a/b.heic?x=1'), 'image/heic');
    assert.equal(imageMimeType('file:///a/photo'), 'image/jpeg');
  });

  it('turns an epoch timestamp into a UTC calendar date', () => {
    assert.equal(isoFromTimestamp(Date.UTC(2026, 5, 1, 23, 59)), '2026-06-01');
  });
});

describe('buildHtml', () => {
  it('prints the verification hash, dossier reference and an inline QR code', () => {
    const html = buildHtml(content());
    assert.ok(html.includes('GOS-AAAAAAAAAA'));
    assert.ok(html.includes(groupHash(HASH, 16)));
    assert.ok(html.includes('<svg'));
  });

  it('escapes owner-supplied text so a name cannot inject markup', () => {
    const html = buildHtml(content({ asset: makeAsset({ name: '<script>alert(1)</script> & "co"' }) }));
    assert.ok(!html.includes('<script>alert(1)</script>'));
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;co&quot;'));
  });

  it('flags a missing invoice and warranty card rather than hiding them', () => {
    const html = buildHtml(content());
    assert.equal(html.match(/NOT ON FILE/g)?.length, 2);
  });

  it('marks an unreadable attachment instead of claiming it verified', () => {
    const html = buildHtml(
      content({
        attachments: [
          { kind: 'receipt', title: 'Receipt', fileUri: 'file://r.jpg', filedOn: '2026-01-01', fingerprint: null },
        ],
      })
    );
    assert.ok(html.includes('FILE UNREADABLE'));
    assert.ok(!html.includes('VERIFIED TAMPER-RESISTANT RECORD'));
  });

  it('says plainly when no serial number is recorded', () => {
    const html = buildHtml(content({ asset: makeAsset({ serialNumber: undefined }) }));
    assert.ok(html.includes('NOT RECORDED'));
  });
});
