import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatMoney, fromCents, parseMoneyInput, toCents } from './money';

describe('money', () => {
  it('converts to integer cents without floating point drift', () => {
    assert.equal(toCents(1799.5), 179950);
    assert.equal(toCents(0.1 + 0.2), 30);
    assert.equal(toCents(19.99), 1999);
  });

  it('round-trips cents', () => {
    assert.equal(fromCents(toCents(1234.56)), 1234.56);
  });

  it('parses typed amounts and rejects nonsense', () => {
    assert.equal(parseMoneyInput('1,799.50'), 1799.5);
    assert.equal(parseMoneyInput('$450'), 450);
    assert.equal(parseMoneyInput(''), null);
    assert.equal(parseMoneyInput('abc'), null);
    assert.equal(parseMoneyInput('1.2.3'), null);
  });

  it('formats whole units with grouping, and cents on request', () => {
    assert.match(formatMoney(1799), /1,799$/);
    assert.match(formatMoney(1799.5, 'AUD', true), /1,799\.50$/);
  });
});
