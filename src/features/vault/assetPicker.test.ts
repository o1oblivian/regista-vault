import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset } from '@/test/factories';

import { assetSubtitle, categoriesInUse, filterAssets, suggestAsset } from './assetPicker';

const burberry = makeAsset({
  id: 'a1',
  name: "Burberry Men's Hero Eau de Parfum 3.3 oz",
  brand: 'Burberry',
  modelNumber: 'HERO33',
  category: 'fragrance',
  location: 'Wardrobe',
});
const leica = makeAsset({
  id: 'a2',
  name: 'Leica M11 Rangefinder Camera',
  brand: 'Leica',
  modelNumber: 'M11-20200',
  serialNumber: 'LC-5043921',
  category: 'cameras',
  location: 'Safe',
});
const rolex = makeAsset({
  id: 'a3',
  name: 'Rolex Submariner Date',
  brand: 'Rolex',
  modelNumber: '126610LN',
  category: 'watches',
  location: 'Safe',
});
const second = makeAsset({ id: 'a4', name: 'Leica Q3', brand: 'Leica', modelNumber: 'Q3-19080', category: 'cameras' });
const all = [burberry, leica, rolex, second];

describe('filterAssets', () => {
  it('returns everything for an empty search', () => {
    assert.equal(filterAssets(all, '').length, 4);
    assert.equal(filterAssets(all, '   ').length, 4);
  });

  it('matches name, brand, model, serial and room, ignoring case', () => {
    assert.deepEqual(filterAssets(all, 'submariner').map((a) => a.id), ['a3']);
    assert.deepEqual(filterAssets(all, 'LEICA').map((a) => a.id), ['a2', 'a4']);
    assert.deepEqual(filterAssets(all, '126610').map((a) => a.id), ['a3']);
    assert.deepEqual(filterAssets(all, 'lc-5043921').map((a) => a.id), ['a2']);
    assert.deepEqual(filterAssets(all, 'wardrobe').map((a) => a.id), ['a1']);
  });

  it('finds a serial typed without its dash and matches the category name', () => {
    assert.deepEqual(filterAssets(all, 'lc5043921').map((a) => a.id), ['a2']);
    assert.deepEqual(filterAssets(all, 'horology').map((a) => a.id), ['a3']);
  });

  it('needs every word to match, in any order', () => {
    assert.deepEqual(filterAssets(all, 'camera leica m11').map((a) => a.id), ['a2']);
    assert.equal(filterAssets(all, 'leica rolex').length, 0);
  });

  it('narrows by category together with the search', () => {
    assert.deepEqual(filterAssets(all, '', 'cameras').map((a) => a.id), ['a2', 'a4']);
    assert.deepEqual(filterAssets(all, 'q3', 'cameras').map((a) => a.id), ['a4']);
    assert.equal(filterAssets(all, 'rolex', 'cameras').length, 0);
  });
});

describe('categoriesInUse', () => {
  it('lists only categories that have an item, once each', () => {
    assert.deepEqual(categoriesInUse(all).sort(), ['cameras', 'fragrance', 'watches']);
    assert.deepEqual(categoriesInUse([]), []);
  });
});

describe('assetSubtitle', () => {
  it('prefers brand and model, then the serial, then the room', () => {
    assert.equal(assetSubtitle(leica), 'Leica · M11-20200');
    assert.equal(assetSubtitle(makeAsset({ brand: '', modelNumber: '', serialNumber: 'ABC123', location: 'Garage' })), 'Serial ABC123');
    assert.equal(assetSubtitle(makeAsset({ brand: '', modelNumber: '', serialNumber: undefined, location: 'Garage' })), 'Garage');
  });
});

describe('suggestAsset', () => {
  it('prefers a serial number match, ignoring punctuation and case', () => {
    assert.equal(suggestAsset(all, { serialNumber: 'lc 5043921' })?.id, 'a2');
  });

  it('matches a model number, and a brand adds weight when two models are close', () => {
    assert.equal(suggestAsset(all, { modelNumber: '126610LN' })?.id, 'a3');
    assert.equal(suggestAsset(all, { modelNumber: 'Q3-19080', brand: 'Leica' })?.id, 'a4');
  });

  it('suggests on a brand alone only when one item has that brand', () => {
    assert.equal(suggestAsset(all, { brand: 'Rolex' })?.id, 'a3');
    assert.equal(suggestAsset(all, { brand: 'Leica' }), null);
  });

  it('stays quiet when nothing fits or two items fit equally', () => {
    assert.equal(suggestAsset(all, { serialNumber: 'ZZ99999' }), null);
    assert.equal(suggestAsset(all, {}), null);
    assert.equal(suggestAsset(all, undefined), null);
    const twin = makeAsset({ id: 'a5', brand: 'Rolex', modelNumber: '126610LN' });
    assert.equal(suggestAsset([...all, twin], { modelNumber: '126610LN' }), null);
  });

  it('ignores a short model that would match too much', () => {
    assert.equal(suggestAsset(all, { modelNumber: 'M11' }), null);
  });
});
