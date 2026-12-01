import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { hasErrors, isValidEmail, validateSignIn, validateSignUp } from './validate';

describe('isValidEmail', () => {
  it('accepts ordinary addresses and ignores surrounding spaces', () => {
    assert.equal(isValidEmail('sam@example.com'), true);
    assert.equal(isValidEmail('  sam.lee@mail.example.com.au '), true);
  });

  it('rejects addresses missing the name, the at sign or a domain suffix', () => {
    for (const bad of ['', 'sam', 'sam@', '@example.com', 'sam@example', 'sam @example.com']) {
      assert.equal(isValidEmail(bad), false, bad);
    }
  });
});

describe('validateSignIn', () => {
  it('passes with an email and any password', () => {
    assert.equal(hasErrors(validateSignIn({ email: 'sam@example.com', password: 'x' })), false);
  });

  it('flags a bad email and an empty password', () => {
    const errors = validateSignIn({ email: 'nope', password: '' });
    assert.ok(errors.email);
    assert.ok(errors.password);
  });
});

describe('validateSignUp', () => {
  it('passes with a name, a valid email and an eight character password', () => {
    assert.equal(hasErrors(validateSignUp({ name: 'Sam', email: 'sam@example.com', password: '12345678' })), false);
  });

  it('requires a name and a password of at least eight characters', () => {
    const errors = validateSignUp({ name: '  ', email: 'sam@example.com', password: '1234567' });
    assert.ok(errors.name);
    assert.ok(errors.password);
    assert.equal(errors.email, undefined);
  });
});
