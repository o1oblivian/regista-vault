import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';

import { applyDraft, draftFromProduct, draftFromTypedName } from './draft';

const PRODUCT = {
  id: '012345678905',
  title: 'Sonos Era 300 Wireless Speaker',
  brand: 'Sonos',
  model: 'E30G1',
  categoryPath: 'Electronics > Audio > Speakers',
  imageUrl: 'https://images.example.com/era300.jpg',
};

describe('draftFromProduct', () => {
  it('carries the name, brand, model and photo, plus the category warranty and service', () => {
    const draft = draftFromProduct(PRODUCT);
    assert.equal(draft.brand, 'Sonos');
    assert.equal(draft.modelNumber, 'E30G1');
    assert.equal(draft.photo, 'https://images.example.com/era300.jpg');
    assert.equal(draft.category, 'audio');
    assert.match(draft.name ?? '', /Era 300/);
    assert.ok(Number(draft.warrantyMonths) > 0);
    assert.ok(Number(draft.serviceDays) > 0);
  });

  it('leaves the model blank rather than writing "Not specified" into the form', () => {
    assert.equal(draftFromProduct({ ...PRODUCT, model: '' }).modelNumber, '');
  });

  it('carries the product\u2019s own photo without the stand-in mark', () => {
    assert.equal(draftFromProduct(PRODUCT).photoIsStandIn, undefined);
  });

  it('carries the category picture marked as a stand-in when the product has no photo', () => {
    const draft = draftFromProduct({ ...PRODUCT, imageUrl: undefined });
    assert.ok(draft.photo?.startsWith('https://'));
    assert.equal(draft.photoIsStandIn, '1');
  });

  it('carries no photo at all for a category with no suitable picture', () => {
    const draft = draftFromProduct({ ...PRODUCT, title: 'Acme Leather Sneakers', brand: 'Acme', categoryPath: '', imageUrl: undefined });
    assert.equal(draft.category, 'footwear');
    assert.equal(draft.photo, undefined);
    assert.equal(draft.photoIsStandIn, undefined);
    assert.equal(applyDraft(emptyFormValues(), draft).photoUri, emptyFormValues().photoUri);
  });
});

describe('applyDraft', () => {
  it('fills the form from a draft and picks the usual place for the category', () => {
    const values = applyDraft(emptyFormValues(), draftFromProduct(PRODUCT));
    assert.equal(values.brand, 'Sonos');
    assert.equal(values.category, 'audio');
    assert.equal(values.location, 'Living room');
    assert.equal(values.photoUri, 'https://images.example.com/era300.jpg');
    assert.notEqual(values.maintenanceIntervalDays, '');
  });

  it('leaves an empty draft on the starting values, including an unchosen category', () => {
    const base = emptyFormValues();
    assert.equal(base.category, '');
    assert.deepEqual(applyDraft(base, {}), base);
  });

  it('ignores a category or number it does not recognise', () => {
    const base = emptyFormValues();
    const values = applyDraft(base, { category: 'spaceship', warrantyMonths: 'abc', serviceDays: '-4' });
    assert.equal(values.category, base.category);
    assert.equal(values.warrantyEndDate, base.warrantyEndDate);
    assert.equal(values.maintenanceIntervalDays, base.maintenanceIntervalDays);
  });

  it('keeps a name the person typed when the draft only offers a name', () => {
    assert.equal(applyDraft(emptyFormValues(), { name: 'Standing desk' }).name, 'Standing desk');
  });

  it('fills the purchase date, warranty, notes and source from a scanned code', () => {
    const values = applyDraft(emptyFormValues(), {
      name: 'TS 55',
      brand: 'Festool',
      modelNumber: 'TS 55',
      purchaseDate: '2025-10-30',
      warrantyMonths: '24',
      notes: 'Plunge saw',
      sourceUrl: 'https://example.com/manual',
    });
    assert.equal(values.purchaseDate, '2025-10-30');
    assert.equal(values.warrantyEndDate, '2027-10-30');
    assert.equal(values.serviceNotes, 'Plunge saw');
    assert.equal(values.specs[0]?.key, 'Source');
    assert.equal(values.specs[0]?.value, 'https://example.com/manual');
  });
});

describe('draftFromTypedName', () => {
  it('works out category, warranty and servicing from a name that no lookup knows', () => {
    const { draft, warrantyNote } = draftFromTypedName('Ninja blendboss');
    assert.equal(draft.name, 'Ninja blendboss');
    assert.equal(draft.photo, undefined);
    assert.equal(draft.photoIsStandIn, undefined);
    assert.equal(draft.warrantyMonths, '12');
    assert.match(warrantyNote, /SharkNinja/);
    assert.ok(Number(draft.serviceDays) > 0);
  });

  it('gives no manufacturer note for a brand that is not on the list', () => {
    assert.equal(draftFromTypedName('Acme gizmo 3000').warrantyNote, '');
  });
});
