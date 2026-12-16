import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { daysBetweenIso } from '@/lib/dates';
import { samplePhotoKey } from '@/lib/samplePhotoUri';

import { SAMPLE_ID_PREFIX, SAMPLE_PHOTO_COUNT, buildSampleItems, isSampleId, withoutDismissedSamples } from './sampleItems';

const TODAY = '2026-12-13';

describe('sample items', () => {
  it('tells samples from real items by id', () => {
    assert.equal(isSampleId(`${SAMPLE_ID_PREFIX}coffee`), true);
    assert.equal(isSampleId('seed-rolex-submariner'), true);
    assert.equal(isSampleId('demo-tech-1'), true);
    assert.equal(isSampleId('asset_1700000000_abc'), false);
    assert.equal(isSampleId('my-seed-pod'), false);
  });

  it('drops samples from the list once a real item is saved or the samples were removed', () => {
    const mixed = [{ id: 'seed-sample-tv' }, { id: 'canon' }, { id: 'demo-tech-1' }];
    assert.deepEqual(withoutDismissedSamples(mixed, false).map((item) => item.id), ['canon']);
    assert.deepEqual(
      withoutDismissedSamples([{ id: 'seed-sample-tv' }, { id: 'seed-sample-drill' }], true).map((item) => item.id),
      []
    );
    assert.deepEqual(
      withoutDismissedSamples([{ id: 'seed-sample-tv' }], false).map((item) => item.id),
      ['seed-sample-tv']
    );
  });

  it('builds four personal items with unique sample ids and no receipts', () => {
    const items = buildSampleItems(TODAY, 'AUD');
    assert.equal(items.length, 4);
    assert.equal(new Set(items.map((item) => item.id)).size, 4);
    for (const { id, input } of items) {
      assert.equal(isSampleId(id), true);
      assert.ok(id.startsWith(SAMPLE_ID_PREFIX));
      assert.equal(input.recordClass, 'personal');
      assert.equal(input.currency, 'AUD');
      assert.equal(input.receiptUrl, undefined);
      assert.equal(input.taxClaimable, undefined);
    }
  });

  it('names them like real products, each word starting with a capital or a digit, never "Sample"', () => {
    const items = buildSampleItems(TODAY, 'AUD');
    assert.deepEqual(
      items.map((item) => [item.input.name, item.input.modelNumber, item.input.purchasePrice]),
      [
        ['Breville Barista Express Coffee Machine', 'ES-100', 649],
        ['LG C4 55-Inch OLED Smart TV', 'TV-55', 1199],
        ['Sony WH-1000XM5 Wireless Headphones', 'HP-300', 349],
        ['DeWalt 18V Brushless Cordless Drill', 'CD-18', 229],
      ]
    );
    for (const { input } of items) {
      for (const word of input.name.split(' ')) assert.doesNotMatch(word.charAt(0), /[a-z]/, `"${word}" in "${input.name}"`);
      assert.doesNotMatch(input.name, /sample/i);
      assert.doesNotMatch(input.brand, /sample/i);
    }
  });

  it('gives each one four different studio photos: a cover and three to swipe through', () => {
    for (const { id, input, extraPhotos } of buildSampleItems(TODAY, 'AUD')) {
      const all = [input.photoUrl, ...extraPhotos];
      assert.equal(all.length, SAMPLE_PHOTO_COUNT, id);
      assert.equal(new Set(all).size, SAMPLE_PHOTO_COUNT, `${id} repeats a photo`);
      for (const uri of all) assert.notEqual(samplePhotoKey(uri), null, `${id}: ${uri} is not a sample photo address`);
    }
  });

  it('ships every picture it names, and lists it for the app to load', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/lib/samplePhotoSource.ts'), 'utf8');
    for (const { id, input, extraPhotos } of buildSampleItems(TODAY, 'AUD')) {
      for (const uri of [input.photoUrl, ...extraPhotos]) {
        const key = samplePhotoKey(uri);
        assert.ok(key, `${id}: ${uri}`);
        assert.ok(existsSync(resolve(process.cwd(), 'assets/samples', `${key}.jpg`)), `assets/samples/${key}.jpg is missing`);
        assert.ok(source.includes(`'${key}': require('../../assets/samples/${key}.jpg')`), `${key} is not listed in samplePhotoSource`);
      }
    }
  });

  it('counts every date back from today, so the warranty states are always on show', () => {
    const items = buildSampleItems(TODAY, 'USD');
    const left = (slug: string) => {
      const item = items.find((candidate) => candidate.id === `${SAMPLE_ID_PREFIX}${slug}`);
      assert.ok(item);
      assert.ok(item.input.purchaseDate < TODAY);
      return daysBetweenIso(TODAY, item.input.warrantyEndDate);
    };
    assert.ok(left('coffee') > 365, 'plenty of cover left');
    const tv = left('tv');
    assert.ok(tv > 0 && tv < 90, `a warranty about to end, got ${tv}`);
    assert.ok(left('headphones') < 0, 'a lapsed warranty');
    assert.ok(left('drill') > 365, 'a long warranty');
  });

  it('gives the same dates for the same day and moves them with the day', () => {
    assert.deepEqual(buildSampleItems(TODAY, 'AUD'), buildSampleItems(TODAY, 'AUD'));
    const later = buildSampleItems('2027-01-13', 'AUD');
    assert.notEqual(later[0]?.input.purchaseDate, buildSampleItems(TODAY, 'AUD')[0]?.input.purchaseDate);
  });
});
