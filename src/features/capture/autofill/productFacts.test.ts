import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PAGE_DETAILS_SCRIPT } from '@/features/catalog/online/pageScripts';

import { factFromSpec } from './itemFacts';
import { isSearchPage, productFacts } from './productFacts';

const URL_ = 'https://www.shop.com/p/fridge';

/** Runs the real page script over a stand-in page, then reads what it sent. */
function read(page: { title?: string; url?: string; meta?: Record<string, string>; ld?: unknown[] }) {
  const sent: string[] = [];
  const document = {
    title: page.title ?? '',
    baseURI: page.url ?? URL_,
    querySelector: () => null,
    querySelectorAll: (selector: string) => {
      if (selector.startsWith('script')) return (page.ld ?? []).map((node) => ({ textContent: JSON.stringify(node) }));
      const key = /"([^"]+)"/.exec(selector)?.[1] ?? '';
      const content = page.meta?.[key];
      return content ? [{ getAttribute: () => content }] : [];
    },
  };
  const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) } };
  new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, document, { href: page.url ?? URL_ });
  return productFacts(sent[0] ?? '');
}

const FRIDGE = {
  '@type': 'Product',
  name: 'LG Side by Side Fridge',
  brand: { name: 'LG' },
  mpn: 'GS-B635PL',
  sku: '558123',
  serialNumber: 'SHOULD-NOT-BE-USED-1',
  additionalProperty: [
    { name: 'Total capacity', value: 635, unitText: 'L' },
    { name: 'Rated power', value: '0.15 kW' },
    { name: 'Voltage', value: '220-240V' },
    { name: 'Energy rating', value: '4.5 stars' },
  ],
};

describe('productFacts', () => {
  it('reads the structured product', () => {
    assert.deepEqual(read({ title: 'LG Side by Side Fridge | Shop', ld: [{ '@graph': [FRIDGE] }] }), {
      source: URL_, brand: 'LG', modelNumber: 'GS-B635PL', capacity: '635 L', power: '150', voltage: '220-240 V', energyRating: '4.5 stars',
    });
  });

  it('never uses the shop name or a bare stock number', () => {
    const facts = read({ title: 'Side by Side Fridge | Shop', meta: { 'og:site_name': 'Shop' }, ld: [{ '@type': 'Product', name: 'Side by Side Fridge', sku: '558123' }] });
    assert.deepEqual(facts, { source: URL_ });
  });

  it('uses OpenGraph and the title when there is no structured product', () => {
    const facts = read({ meta: { 'og:title': 'Haier 450L Fridge', 'product:brand': 'Haier', 'product:mfr_part_no': 'HRF450' } });
    assert.deepEqual(facts, { source: URL_, brand: 'Haier', modelNumber: 'HRF450', capacity: '450 L' });
  });

  it('picks the product the page is about, or none', () => {
    const other = { '@type': 'Product', name: 'Samsung Washer', brand: 'Samsung', model: 'WW90' };
    assert.equal(read({ title: 'LG Side by Side Fridge', ld: [other, FRIDGE] })?.brand, 'LG');
    assert.equal(read({ title: 'Kitchen deals', ld: [other, FRIDGE] })?.modelNumber, undefined);
  });

  it('leaves conflicting figures blank', () => {
    const facts = read({ title: 'LG 635L Fridge', ld: [{ ...FRIDGE, name: 'LG 635L Fridge', additionalProperty: [{ name: 'Gross capacity', value: '635 L' }, { name: 'Net capacity', value: '600 L' }] }] });
    assert.equal(facts?.capacity, undefined);
  });

  it('does not take ratings from an accessory title', () => {
    assert.equal(read({ title: 'Battery for 18V Drill' })?.voltage, undefined);
    assert.equal(read({ title: 'Anker 65W Charger' })?.power, undefined);
  });

  it('ignores search results and messages that are not a page', () => {
    assert.equal(read({ title: 'LG fridge - Google Search', url: 'https://www.google.com/search?q=lg' }), null);
    assert.equal(isSearchPage('https://www.google.com.au/search?q=lg'), true);
    assert.equal(isSearchPage('https://store.google.com/product/pixel'), false);
    assert.equal(productFacts('not json'), null);
    assert.equal(productFacts('{"type":"pickMiss"}'), null);
  });
});

it('a specification row counts only when it is about the whole product and has a unit', () => {
  assert.deepEqual(factFromSpec('Power (W)', '1800'), { power: '1800' });
  assert.deepEqual(factFromSpec('Power', '1800'), {});
  assert.deepEqual(factFromSpec('Power', '1850-2200 W'), {});
  assert.deepEqual(factFromSpec('Output power', '1000 W'), {});
  assert.deepEqual(factFromSpec('Freezer capacity', '100 L'), {});
  assert.deepEqual(factFromSpec('Voltage', '240V 50Hz'), { voltage: '240 V' });
  assert.deepEqual(factFromSpec('Energy class', 'A++'), { energyRating: 'A++' });
});