import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { decideScan, judgeScan, rejectMessage, verifyLinkFromScan } from './scanVerdict';

const HASH = 'a'.repeat(64);

describe('verifyLinkFromScan', () => {
  it('reads the dossier id and hash out of a Regista verification link', () => {
    assert.deepEqual(verifyLinkFromScan(`regista://verify?d=abc-123&h=${HASH}`), { id: 'abc-123', hash: HASH });
    assert.deepEqual(verifyLinkFromScan(`  REGISTA://verify?h=${HASH}&d=abc-123  `), { id: 'abc-123', hash: HASH });
  });

  it('still recognises the link when a part is missing, so the verify screen can say it is unreadable', () => {
    assert.deepEqual(verifyLinkFromScan('regista://verify'), { id: '', hash: '' });
    assert.deepEqual(verifyLinkFromScan('regista://verify?d=abc'), { id: 'abc', hash: '' });
  });

  it('is null for anything else, including another Regista address', () => {
    assert.equal(verifyLinkFromScan('regista://settings'), null);
    assert.equal(verifyLinkFromScan('regista://verifying?d=1'), null);
    assert.equal(verifyLinkFromScan('https://example.com/verify?d=1&h=2'), null);
    assert.equal(verifyLinkFromScan('0194644177744'), null);
  });
});

describe('judgeScan', () => {
  it('sends a Regista verification link to the verify screen', () => {
    assert.deepEqual(judgeScan(`regista://verify?d=abc&h=${HASH}`), { kind: 'verify', id: 'abc', hash: HASH });
  });

  it('sets aside codes that are not about a product', () => {
    const reasons: Record<string, string> = {
      'WIFI:S:home;T:WPA;P:secret;;': 'wifi',
      'otpauth://totp/Acme:me@example.com?secret=JBSWY3DPEHPK3PXP': 'authenticator',
      'otpauth-migration://offline?data=abc': 'authenticator',
      'BEGIN:VCARD\nVERSION:3.0\nFN:Ada\nEND:VCARD': 'contact',
      'MECARD:N:Ada;TEL:123;;': 'contact',
      'BEGIN:VEVENT\nSUMMARY:Lunch\nEND:VEVENT': 'calendar',
      'mailto:support@example.com': 'email',
      'MATMSG:TO:a@b.co;SUB:hi;BODY:yo;;': 'email',
      'tel:+15551234567': 'phone',
      'SMSTO:+15551234567:hi': 'phone',
      'geo:37.78,-122.41': 'location',
      'bitcoin:1BoatSLRHtKNngkdXEeobR76b53LETtpyT': 'payment',
      'upi://pay?pa=a@b&am=1': 'payment',
      'javascript:alert(1)': 'app',
      'data:text/html;base64,PGgxPmhpPC9oMT4=': 'app',
      'fb://profile/123': 'app',
      'intent://scan/#Intent;scheme=zxing;end': 'app',
    };
    for (const [text, reason] of Object.entries(reasons)) {
      const verdict = judgeScan(text);
      assert.equal(verdict.kind, 'reject', text);
      if (verdict.kind === 'reject') assert.equal(verdict.reason, reason, text);
    }
  });

  it('sets aside JSON that starts like a record but cannot be parsed', () => {
    for (const text of ['{"model":"DB351SDANZ"', '{model: DB351}', '[{"a":1},', '["x", ']) {
      const verdict = judgeScan(text);
      assert.equal(verdict.kind, 'reject', text);
      if (verdict.kind === 'reject') assert.equal(verdict.reason, 'malformed', text);
    }
  });

  it('lets a product through: barcodes, web links, valid JSON, and label text', () => {
    for (const text of [
      '0194644177744',
      'https://www.registryourninja.com/?m=DB351SDANZ',
      'http://example.com/p/1',
      '{"model":"DB351SDANZ","serial":"R13X3099F3A4"}',
      '[{"model":"X"}]',
      'Model: DB351SDANZ\nS/N: R13X3099F3A4',
      '(01)09506000134352(21)SN12345',
      'DB351SDANZ',
    ]) {
      assert.deepEqual(judgeScan(text), { kind: 'product' }, text);
    }
  });

  it('judges the start of the code only, so a label that mentions Wi-Fi is not set aside', () => {
    assert.deepEqual(judgeScan('Model: AX6000 (Wi-Fi 6, WIFI:ready)\nS/N: R13X3099F3A4'), { kind: 'product' });
  });

  it('ignores a byte-order mark in front of the payload', () => {
    assert.equal(judgeScan('\uFEFFWIFI:S:home;T:WPA;P:secret;;').kind, 'reject');
  });

  it('explains each set-aside code in plain words with what to do next', () => {
    assert.match(rejectMessage('wifi'), /Wi-Fi/);
    assert.match(rejectMessage('wifi'), /not a product/);
    assert.match(rejectMessage('wifi'), /barcode or its label/);
    assert.match(rejectMessage('malformed'), /cannot read/);
  });
});

describe('decideScan', () => {
  it('hands a verification link on as a QR with the verify flag', () => {
    const text = `regista://verify?d=abc&h=${HASH}`;
    assert.deepEqual(decideScan('qr', text), { action: 'use', code: text, kind: 'qr', verify: true });
  });

  it('ignores a non-product QR and says why', () => {
    const decision = decideScan('qr', 'WIFI:S:home;T:WPA;P:secret;;');
    assert.equal(decision.action, 'ignore');
    if (decision.action === 'ignore') assert.match(decision.note ?? '', /Wi-Fi/);
  });

  it('ignores an empty read quietly', () => {
    assert.deepEqual(decideScan('qr', '   '), { action: 'ignore' });
  });

  it('uses a UPC or EAN as a product number', () => {
    assert.deepEqual(decideScan('ean13', '4006381333931'), { action: 'use', code: '4006381333931', kind: 'linear' });
    assert.deepEqual(decideScan('upc_a', '036000291452'), { action: 'use', code: '036000291452', kind: 'linear' });
  });

  it('expands a UPC-E to the UPC-A catalogs list', () => {
    assert.deepEqual(decideScan('upc_e', '04252614'), { action: 'use', code: '042100005264', kind: 'linear' });
  });

  it('treats a 1D value that is not a product number as a serial', () => {
    assert.deepEqual(decideScan('code128', 'R13X3099F3A4'), { action: 'use', code: 'R13X3099F3A4', kind: 'identifier' });
    assert.deepEqual(decideScan('code39', 'DB351SDANZ'), { action: 'use', code: 'DB351SDANZ', kind: 'identifier' });
    assert.deepEqual(decideScan('code128', '4006381333932'), { action: 'use', code: '4006381333932', kind: 'identifier' });
  });

  it('drops a 1D read that is too short, or an ITF number with a wrong check digit, without a message', () => {
    assert.deepEqual(decideScan('code128', 'AB1'), { action: 'ignore' });
    assert.deepEqual(decideScan('itf14', '04006381333934'), { action: 'ignore' });
  });

  it('keeps a QR that carries a link or label on the QR path', () => {
    assert.deepEqual(decideScan('qr', 'https://www.saucony.com/en/omni-9'), {
      action: 'use',
      code: 'https://www.saucony.com/en/omni-9',
      kind: 'qr',
    });
    assert.deepEqual(decideScan('qr', 'Model: DB351SDANZ'), { action: 'use', code: 'Model: DB351SDANZ', kind: 'qr' });
  });

  it('keeps a QR that is only a product number on the barcode path', () => {
    assert.deepEqual(decideScan('qr', '0194644177744'), { action: 'use', code: '0194644177744', kind: 'linear' });
  });

  it('routes a read with no symbol the way a scan always was', () => {
    assert.deepEqual(decideScan(undefined, '0194644177744'), { action: 'use', code: '0194644177744', kind: 'linear' });
    assert.deepEqual(decideScan(undefined, 'https://example.com/p/1'), { action: 'use', code: 'https://example.com/p/1', kind: 'qr' });
  });
});
