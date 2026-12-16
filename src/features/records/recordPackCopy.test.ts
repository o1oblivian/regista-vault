import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  claimPackSetupNote,
  recordPackAttestation,
  recordPackFileName,
  recordPackPurpose,
  recordPackShareTitle,
} from './recordPackCopy';

describe('record pack wording', () => {
  it('tells an insurer and a buyer what the pack is, and what it is not', () => {
    assert.match(recordPackPurpose('insurer'), /For an insurer/);
    assert.match(recordPackPurpose('insurer'), /on this phone/);
    assert.match(
      recordPackPurpose('insurer', { commercial: true, businessName: 'North Workshop' }),
      /equipment[\s\S]*North Workshop/
    );
    assert.match(recordPackPurpose('insurer', { commercial: true, businessName: 'North Workshop' }), /calibration/);
    assert.equal(
      recordPackPurpose('buyer'),
      'For a buyer. What was bought, the serial, the photos and the service history, as recorded on this phone.'
    );
    assert.match(recordPackAttestation('insurer'), /appraisal or proof of ownership/);
    assert.match(recordPackAttestation('insurer'), /not an independent valuation/);
    assert.match(recordPackAttestation('buyer'), /not a price the item will sell for/);
    assert.equal(recordPackShareTitle('buyer'), 'Record pack for a buyer');
    assert.match(claimPackSetupNote(), /Free, on this phone, with no account/);
    assert.match(claimPackSetupNote(), /PDF for an insurer/);
  });

  it('builds a shareable file name from the item', () => {
    assert.equal(recordPackFileName('Sony WH-1000XM6'), 'Sony-WH-1000XM6-record-pack.pdf');
    assert.equal(recordPackFileName('  '), 'item-record-pack.pdf');
  });
});
