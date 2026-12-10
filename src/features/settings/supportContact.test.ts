import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatDiagnostics, isPlausibleEmail, platformLabel, ticketRef, validateSupportForm } from './supportContact';

describe('support contact', () => {
  const info = { appVersion: '1.2.3', platform: 'Android', osVersion: '15', userId: 'user-1' };

  it('lists version, platform, OS and the account id', () => {
    const text = formatDiagnostics(info);
    assert.match(text, /App version: 1\.2\.3/);
    assert.match(text, /Platform: Android/);
    assert.match(text, /OS version: 15/);
    assert.match(text, /User ID: user-1/);
  });

  it('says so when nobody is signed in', () => {
    assert.match(formatDiagnostics({ ...info, userId: undefined }), /User ID: not signed in/);
  });

  it('writes the reference people quote', () => {
    assert.equal(ticketRef(1001), 'RG-1001');
  });

  it('names the platforms the way people write them', () => {
    assert.equal(platformLabel('ios'), 'iOS');
    assert.equal(platformLabel('android'), 'Android');
    assert.equal(platformLabel('web'), 'web');
  });

  it('accepts ordinary addresses and rejects broken ones', () => {
    assert.equal(isPlausibleEmail(' me@example.com '), true);
    for (const bad of ['', 'me', 'me@', 'me@example', '@example.com', 'a b@example.com']) {
      assert.equal(isPlausibleEmail(bad), false, bad);
    }
  });

  it('asks for a real message and a reply address', () => {
    assert.deepEqual(validateSupportForm('My receipts will not sync', 'me@example.com'), {});
    assert.ok(validateSupportForm('help', 'me@example.com').message);
    assert.ok(validateSupportForm('          short   ', 'me@example.com').message);
    assert.ok(validateSupportForm('x'.repeat(4001), 'me@example.com').message);
    assert.ok(validateSupportForm('My receipts will not sync', 'nope').email);
    const both = validateSupportForm('', '');
    assert.ok(both.message && both.email);
  });
});
