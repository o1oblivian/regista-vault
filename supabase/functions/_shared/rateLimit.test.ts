import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { clientKey, createRateLimiter, declaresTooLarge } from './rateLimit';

describe('createRateLimiter', () => {
  it('allows up to the limit and then refuses, with a retry time', () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: 60_000 });
    for (let index = 0; index < 3; index += 1) assert.equal(limiter.check('a', 1000 + index).allowed, true);
    const refused = limiter.check('a', 10_000);
    assert.equal(refused.allowed, false);
    assert.equal(refused.retryAfterSeconds, 51);
  });

  it('counts each caller on its own', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    assert.equal(limiter.check('a', 0).allowed, true);
    assert.equal(limiter.check('b', 0).allowed, true);
    assert.equal(limiter.check('a', 1).allowed, false);
  });

  it('lets a caller back in once the window has passed', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    assert.equal(limiter.check('a', 0).allowed, true);
    assert.equal(limiter.check('a', 500).allowed, false);
    assert.equal(limiter.check('a', 1001).allowed, true);
  });

  it('does not count refused calls against the caller', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    limiter.check('a', 0);
    for (let at = 100; at < 900; at += 100) limiter.check('a', at);
    assert.equal(limiter.check('a', 1001).allowed, true);
  });

  it('forgets the quietest callers when too many are tracked', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    limiter.check('a', 0);
    limiter.check('b', 1);
    limiter.check('c', 2);
    assert.equal(limiter.check('a', 3).allowed, true);
    assert.equal(limiter.check('c', 4).allowed, false);
  });
});

describe('clientKey', () => {
  it('takes the first forwarded address', () => {
    assert.equal(clientKey(new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })), '203.0.113.9');
  });

  it('prefers the proxy header and falls back to one shared bucket', () => {
    assert.equal(clientKey(new Headers({ 'cf-connecting-ip': '198.51.100.4', 'x-forwarded-for': '1.1.1.1' })), '198.51.100.4');
    assert.equal(clientKey(new Headers()), 'unknown');
  });

  it('ignores an absurdly long header', () => {
    assert.equal(clientKey(new Headers({ 'x-forwarded-for': 'a'.repeat(200) })), 'unknown');
  });
});

describe('declaresTooLarge', () => {
  it('flags a declared size over the limit only', () => {
    assert.equal(declaresTooLarge(new Headers({ 'content-length': '5000' }), 2048), true);
    assert.equal(declaresTooLarge(new Headers({ 'content-length': '100' }), 2048), false);
    assert.equal(declaresTooLarge(new Headers(), 2048), false);
  });
});
