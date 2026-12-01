import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { friendlyAuthMessage, parseAuthRedirect } from './authText';

describe('friendlyAuthMessage', () => {
  it('rewrites the common service errors in plain words', () => {
    assert.match(friendlyAuthMessage('Invalid login credentials'), /do not match/);
    assert.match(friendlyAuthMessage('Email not confirmed'), /Confirm your email/);
    assert.match(friendlyAuthMessage('User already registered'), /already exists/);
    assert.match(friendlyAuthMessage('Email rate limit exceeded'), /Too many attempts/);
  });

  it('leaves anything it does not recognise alone', () => {
    assert.equal(friendlyAuthMessage('Something odd'), 'Something odd');
  });
});

describe('parseAuthRedirect', () => {
  it('reads tokens from the fragment', () => {
    const parsed = parseAuthRedirect('regista://auth/callback#access_token=abc&refresh_token=def&type=signup');
    assert.deepEqual(parsed, { accessToken: 'abc', refreshToken: 'def', code: undefined, type: 'signup' });
  });

  it('reads a code from the query', () => {
    const parsed = parseAuthRedirect('exp://10.0.0.45:8081/--/auth/callback?code=xyz');
    assert.equal(parsed.code, 'xyz');
    assert.equal(parsed.accessToken, undefined);
  });

  it('returns nothing for an address without credentials', () => {
    assert.deepEqual(parseAuthRedirect('regista://auth/callback'), {
      accessToken: undefined,
      refreshToken: undefined,
      code: undefined,
      type: undefined,
    });
  });
});
