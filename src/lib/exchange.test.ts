import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { convertAmount, parseRatePayload, setRateTable } from './exchange';

describe('exchange', () => {
  it('converts through the dollar and leaves the same currency alone', () => {
    setRateTable({ asOf: null, rates: { USD: 1, AUD: 1.5, CAD: 1.25 } });
    assert.equal(convertAmount(150, 'AUD', 'AUD'), 150);
    assert.equal(convertAmount(150, 'AUD', 'USD'), 100);
    assert.equal(convertAmount(150, 'AUD', 'CAD'), 125);
    assert.equal(convertAmount(10, 'XXX', 'USD'), 10, 'an unknown currency is not guessed at');
  });

  it('accepts a complete payload and rejects anything else', () => {
    const ok = parseRatePayload({ result: 'success', time_last_update_utc: 'Tue, 01 Dec 2026 00:00:01 +0000', rates: { USD: 1, AUD: 1.5, EXTRA: 9 } }, ['USD', 'AUD']);
    assert.deepEqual(ok?.rates, { USD: 1, AUD: 1.5 });
    assert.ok(ok?.asOf?.startsWith('2026-12-01'));
    assert.equal(parseRatePayload({ result: 'error' }, ['USD']), null);
    assert.equal(parseRatePayload({ result: 'success', rates: { USD: 1 } }, ['USD', 'AUD']), null);
    assert.equal(parseRatePayload(null, ['USD']), null);
  });
});
