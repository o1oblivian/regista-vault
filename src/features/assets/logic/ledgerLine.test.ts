import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ledgerItemTitle, ledgerMeta } from './ledgerLine';

describe('ledgerItemTitle', () => {
  it('drops a leading brand so the model is the title', () => {
    assert.equal(ledgerItemTitle('Toyota HiLux SR5 double cab', 'Toyota'), 'HiLux SR5 double cab');
    assert.equal(ledgerItemTitle('Hilti TE 70-ATC demolition hammer', 'Hilti'), 'TE 70-ATC demolition hammer');
  });

  it('matches the brand without caring about case', () => {
    assert.equal(ledgerItemTitle('toyota HiLux SR5', 'Toyota'), 'HiLux SR5');
  });

  it('leaves a name that does not start with the brand', () => {
    assert.equal(ledgerItemTitle('Office chair', 'Herman Miller'), 'Office chair');
  });

  it('keeps the name when stripping the brand would leave it blank', () => {
    assert.equal(ledgerItemTitle('Toyota', 'Toyota'), 'Toyota');
  });

  it('strips the first maker when the brand is a collaboration', () => {
    assert.equal(
      ledgerItemTitle('Nike Air Jordan 1 Low OG', 'Nike x Travis Scott'),
      'Air Jordan 1 Low OG',
    );
  });
});

describe('ledgerMeta', () => {
  it('keeps brand, date and status, and skips a model the title already shows', () => {
    assert.equal(
      ledgerMeta({
        brand: 'Toyota',
        modelNumber: 'HiLux SR5',
        title: 'HiLux SR5 double cab',
        date: '8 Oct 2025',
        status: 'Verified',
      }),
      'Toyota · 8 Oct 2025 · Verified',
    );
    assert.equal(
      ledgerMeta({
        brand: 'Hilti',
        modelNumber: 'TE 70-ATC',
        title: 'TE 70-ATC demolition hammer',
        date: '2 Sep 2026',
        status: 'Unverified',
      }),
      'Hilti · 2 Sep 2026 · Unverified',
    );
  });

  it('keeps a model number that is not already in the title', () => {
    assert.equal(
      ledgerMeta({
        brand: 'Apple',
        modelNumber: 'MUW73X/A',
        title: 'MacBook Pro 16" M3 Max',
        date: '12 Aug 2025',
        status: 'Partial proof',
      }),
      'Apple · MUW73X/A · 12 Aug 2025 · Partial proof',
    );
  });
});
