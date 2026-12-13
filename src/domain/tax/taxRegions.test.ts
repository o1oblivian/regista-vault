import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { taxName } from '@/features/assets/form/locationPlaces';
import { CURRENCY_OPTIONS } from '@/lib/money';

import {
  TAX_REGIONS,
  isTaxRegionCode,
  itemTaxRegion,
  regionLabel,
  taxBlurb,
  taxRegionFor,
  taxTitle,
} from './taxRegions';

describe('tax regions', () => {
  it('cover every country the owner can choose in Settings, in the same order', () => {
    assert.deepEqual(
      TAX_REGIONS.map((region) => region.code),
      CURRENCY_OPTIONS.map((option) => option.code)
    );
    for (const option of CURRENCY_OPTIONS) {
      const region = taxRegionFor(option.code);
      assert.equal(region.country, option.country, option.code);
      assert.ok(region.name !== '', option.code);
    }
  });

  it('name the tax each country charges', () => {
    assert.equal(taxRegionFor('AUD').name, 'GST');
    assert.equal(taxRegionFor('NZD').name, 'GST');
    assert.equal(taxRegionFor('GBP').name, 'VAT');
    assert.equal(taxRegionFor('EUR').name, 'VAT');
    assert.equal(taxRegionFor('USD').name, 'sales tax');
    assert.equal(taxRegionFor('CAD').name, 'GST/HST');
    assert.equal(taxRegionFor('SGD').name, 'GST');
    assert.equal(taxRegionFor('JPY').name, 'consumption tax');
  });

  it('keep the old taxName answers, and fall back to "tax" for a currency with no region', () => {
    for (const [currency, name] of [['AUD', 'GST'], ['USD', 'sales tax'], ['GBP', 'VAT'], ['JPY', 'consumption tax']] as const) {
      assert.equal(taxName(currency), name);
    }
    assert.equal(taxName('XYZ'), 'tax');
    assert.equal(taxRegionFor(undefined).name, 'tax');
    assert.equal(taxRegionFor('HKD').name, 'tax');
  });

  it('follow the item currency unless the owner chose a country for that item', () => {
    assert.equal(itemTaxRegion({ currency: 'AUD' }).code, 'AUD');
    assert.equal(itemTaxRegion({ currency: 'AUD', originalCurrency: 'GBP' }).code, 'GBP');
    assert.equal(itemTaxRegion({ currency: 'AUD', originalCurrency: 'GBP', taxRegion: 'EUR' }).code, 'EUR');
    assert.equal(itemTaxRegion({ currency: 'AUD', taxRegion: 'not-a-region' }).code, 'AUD');
  });

  it('recognise a region code', () => {
    assert.equal(isTaxRegionCode('NZD'), true);
    assert.equal(isTaxRegionCode('nzd'), false);
    assert.equal(isTaxRegionCode(undefined), false);
    assert.equal(isTaxRegionCode(''), false);
  });

  it('read well in a title', () => {
    assert.equal(taxTitle('GST'), 'GST');
    assert.equal(taxTitle('sales tax'), 'Sales tax');
    assert.equal(regionLabel(taxRegionFor('AUD')), 'Australia · GST');
    assert.equal(regionLabel(taxRegionFor('USD')), 'United States · Sales tax');
  });

  it('explain each kind of tax without ruling on a claim', () => {
    for (const region of TAX_REGIONS) {
      const blurb = taxBlurb(region);
      assert.ok(blurb.length > 40, region.code);
      assert.doesNotMatch(blurb, /\byou (can|will|are entitled)\b/i, `${region.code} must not promise a claim`);
    }
    assert.match(taxBlurb(taxRegionFor('AUD')), /GST/);
    assert.match(taxBlurb(taxRegionFor('USD')), /use tax/);
    assert.match(taxBlurb(taxRegionFor('HKD')), /no general sales tax/);
  });
});
