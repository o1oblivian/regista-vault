import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { claimHint, claimUseCopy, claimableInfo, filedAsInfo, formTaxCode, purchasedFromInfo, taxInfo } from './fieldInfo';

describe('price step info', () => {
  it('follows the item currency unless a tax country was chosen for this item', () => {
    assert.equal(formTaxCode('AUD', ''), 'AUD');
    assert.equal(formTaxCode('AUD', 'GBP'), 'GBP');
  });

  it('names the tax and the shops for the selected currency', () => {
    const australia = taxInfo('AUD');
    assert.equal(australia.title, 'Australia · GST');
    assert.match(australia.message, /GST/);
    assert.match(purchasedFromInfo('AUD').message, /JB Hi-Fi/);
    assert.match(purchasedFromInfo('AUD').message, /Australia/);

    const states = taxInfo('USD');
    assert.equal(states.title, 'United States · Sales tax');
    assert.match(states.message, /Sales tax|sales tax/);
    assert.match(purchasedFromInfo('USD').message, /Best Buy/);
    assert.doesNotMatch(purchasedFromInfo('USD').message, /JB Hi-Fi/);

    assert.match(filedAsInfo('GBP').message, /United Kingdom/);
    assert.match(filedAsInfo('GBP').message, /VAT/);
    assert.match(claimableInfo('JPY').message, /Japan/);
    assert.match(claimableInfo('JPY').message, /consumption tax/);
    assert.match(claimableInfo('JPY').message, /JPY/);
  });
});

describe('claimable copy follows the file the record is in', () => {
  it('words the switch for school rebates, education credits, health/NDIS and insurance on a School / Kids record', () => {
    assert.equal(
      claimHint('school', 'GST'),
      'Turn on if you plan to claim this item for school rebates, education credits, health/NDIS, or insurance.'
    );
  });

  it('keeps the business wording, naming the tax, for Work and for every other file', () => {
    const work = 'Turn on if you plan to claim this item, or the GST on it, as a business or work expense.';
    for (const recordClass of ['work', 'personal', 'collectible', ''] as const) assert.equal(claimHint(recordClass, 'GST'), work, recordClass);
    assert.match(claimHint('work', 'VAT'), /the VAT on it/);
  });

  it('never calls a School / Kids claim a business one', () => {
    assert.doesNotMatch(claimHint('school', 'GST'), /business|work/i);
    assert.doesNotMatch(claimableInfo('AUD', 'school').message, /business|work expense|for work/i);
    assert.doesNotMatch(claimUseCopy('school').label, /business/i);
    assert.doesNotMatch(claimUseCopy('school').info.message, /business|work/i);
  });

  it('names the school share in the field label and its info', () => {
    assert.equal(claimUseCopy('school').label, 'School use (%)');
    assert.equal(claimUseCopy('school').info.title, 'School use');
    assert.equal(claimUseCopy('work').label, 'Business use (%)');
    assert.equal(claimUseCopy('').label, 'Business use (%)');
    assert.equal(claimUseCopy('work').info.title, 'Business use');
  });

  it('still names the country, the tax and the currency in the School / Kids info, and leaves Work unchanged', () => {
    const school = claimableInfo('GBP', 'school').message;
    assert.match(school, /United Kingdom/);
    assert.match(school, /VAT/);
    assert.match(school, /school rebates, education credits, health\/NDIS or insurance/);
    assert.match(school, /GBP/);
    assert.match(claimableInfo('GBP', 'work').message, /as a work expense/);
    assert.equal(claimableInfo('GBP').message, claimableInfo('GBP', 'work').message);
  });

  it('tells the owner that School / Kids shows the claim switch as well as Work / Business', () => {
    const message = filedAsInfo('AUD').message;
    assert.match(message, /School \/ Kids/);
    assert.match(message, /Work \/ Business or School \/ Kids is what shows the claim switch/);
  });
});
