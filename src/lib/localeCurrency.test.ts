import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { currencyFromDevice, currencyFromLocale, currencyFromLocales, regionFromLanguageTag } from './localeCurrency';

describe('locale currency', () => {
  it('reads Australia from the region or the en-AU language tag', () => {
    assert.equal(currencyFromLocale({ regionCode: 'AU', currencyCode: null }), 'AUD');
    assert.equal(currencyFromLocale({ languageTag: 'en-AU', currencyCode: null }), 'AUD');
    assert.equal(currencyFromLocale({ languageRegionCode: 'AU' }), 'AUD');
    assert.equal(regionFromLanguageTag('en-AU'), 'AU');
    assert.equal(regionFromLanguageTag('zh-Hans-AU'), 'AU');
  });

  it('keeps an Australian locale on AUD even when the currency code says USD', () => {
    assert.equal(currencyFromLocale({ regionCode: 'AU', languageTag: 'en-AU', currencyCode: 'USD' }), 'AUD');
  });

  it('uses the United States locale for USD', () => {
    assert.equal(currencyFromLocale({ regionCode: 'US', languageTag: 'en-US', currencyCode: null }), 'USD');
  });

  it('maps a eurozone region and falls back to a supported currency code', () => {
    assert.equal(currencyFromLocale({ languageTag: 'de-DE', currencyCode: null }), 'EUR');
    assert.equal(currencyFromLocale({ currencyCode: 'gbp' }), 'GBP');
  });

  it('returns nothing when the locale cannot be determined', () => {
    assert.equal(currencyFromLocale({ languageTag: 'en', currencyCode: null, regionCode: null }), null);
    assert.equal(currencyFromLocales([{ languageTag: 'en' }, { languageTag: 'en-AU' }]), 'AUD');
    assert.equal(currencyFromLocales([{ languageTag: 'en' }]), null);
  });

  it('defaults an Australian device to AUD when English (United States) is listed first', () => {
    const locales = [
      { languageTag: 'en-US', regionCode: 'US', currencyCode: null },
      { languageTag: 'en-AU', regionCode: 'AU', currencyCode: null },
    ];
    assert.equal(currencyFromDevice(locales, 'Australia/Sydney'), 'AUD');
    assert.equal(currencyFromDevice([{ languageTag: 'en-US', regionCode: 'US' }], 'Australia/Sydney'), 'AUD');
    assert.equal(currencyFromDevice([{ languageTag: 'en-US', regionCode: 'US' }], 'America/New_York'), 'USD');
    assert.equal(
      currencyFromDevice(
        [
          { languageTag: 'en-US', regionCode: 'US' },
          { languageTag: 'en-AU', regionCode: 'AU' },
        ],
        'America/New_York'
      ),
      'USD'
    );
  });
});
