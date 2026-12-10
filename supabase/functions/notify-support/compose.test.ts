import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildAckEmail, buildInboxEmail, escapeHtml, sameSecret, ticketRef } from './compose.ts';

const row = {
  ticket_no: 1042,
  reply_email: 'sam@example.com',
  message: 'My receipts will not sync.\nSecond line.',
  diagnostics: 'App version: 1.0.0\nPlatform: Android\nOS version: 15\nUser ID: u-1',
  created_at: '2026-12-10T03:00:00Z',
};

describe('support emails', () => {
  it('writes the reference the way people quote it', () => {
    assert.equal(ticketRef(1042), 'RG-1042');
  });

  it('sends the inbox copy with the sender as Reply-To', () => {
    const email = buildInboxEmail(row, 'support@example.com');
    assert.equal(email.to, 'support@example.com');
    assert.equal(email.replyTo, 'sam@example.com');
    assert.equal(email.subject, '[Regista RG-1042] My receipts will not sync. Second line.');
    assert.match(email.text, /^My receipts will not sync\./);
    assert.match(email.text, /Reference: RG-1042/);
    assert.match(email.text, /Platform: Android/);
    assert.match(email.text, /User ID: u-1/);
  });

  it('shortens a long first line in the subject', () => {
    const email = buildInboxEmail({ ...row, message: 'x'.repeat(200) }, 'a@b.co');
    assert.ok(email.subject.length < 90);
    assert.ok(email.subject.endsWith('…'));
  });

  it('keeps line breaks out of the subject and the reply address', () => {
    const email = buildInboxEmail(
      { ...row, message: 'Hi\r\nBcc: spy@example.com', reply_email: 'sam@example.com\r\nBcc: spy@example.com' },
      'a@b.co'
    );
    assert.doesNotMatch(email.subject, /[\r\n]/);
    assert.doesNotMatch(email.replyTo ?? '', /[\r\n]/);
  });

  it('escapes anything that looks like markup, in the message and the details', () => {
    const email = buildInboxEmail({ ...row, message: '<script>alert(1)</script> & "quotes"', diagnostics: '<b>x</b>' }, 'a@b.co');
    assert.doesNotMatch(email.html, /<script>/);
    assert.doesNotMatch(email.html, /<b>x/);
    assert.match(email.html, /&lt;script&gt;/);
    assert.equal(escapeHtml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  });

  it('acknowledges the sender with their reference', () => {
    const ack = buildAckEmail(row);
    assert.equal(ack.to, 'sam@example.com');
    assert.equal(ack.subject, 'We got your message (RG-1042)');
    assert.match(ack.text, /RG-1042/);
    assert.match(ack.text, /My receipts will not sync/);
    assert.equal(ack.replyTo, undefined);
  });

  it('compares secrets without accepting a near miss', () => {
    assert.equal(sameSecret('abc123', 'abc123'), true);
    assert.equal(sameSecret('abc124', 'abc123'), false);
    assert.equal(sameSecret('abc12', 'abc123'), false);
    assert.equal(sameSecret(null, 'abc123'), false);
    assert.equal(sameSecret('', ''), false);
  });
});
