import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { deckOf } from '@/domain/assets/categories';
import { emptyFormValues, toAssetInput } from '@/features/assets/form/formValues';
import { ASSET_CATEGORIES, type Asset, type AssetCategory } from '@/types/asset';

import { applyRegistryType } from './applyType';
import {
  REGISTRY_GROUPS,
  REGISTRY_TYPES,
  describeType,
  findGroup,
  findType,
  groupsIn,
  typeFromWords,
  kindLabel,
  searchTypes,
  typesIn,
} from './registry';

function asset(overrides: Partial<Asset> & { category: AssetCategory }): Asset {
  return {
    id: 'a',
    name: 'Thing',
    brand: 'Brand',
    modelNumber: 'M1',
    purchasePrice: 1000,
    currency: 'AUD',
    purchaseDate: '2026-01-01',
    warrantyEndDate: '2028-01-01',
    photoUrl: '',
    location: 'Home',
    status: 'unverified',
    specs: {},
    ...overrides,
  };
}

describe('registry data', () => {
  it('gives every type a real group, a unique id and a sensible warranty', () => {
    const groupIds = new Set(REGISTRY_GROUPS.map((group) => group.id));
    assert.equal(groupIds.size, REGISTRY_GROUPS.length, 'group ids are unique');

    const typeIds = new Set(REGISTRY_TYPES.map((type) => type.id));
    assert.equal(typeIds.size, REGISTRY_TYPES.length, 'type ids are unique');

    for (const type of REGISTRY_TYPES) {
      assert.ok(groupIds.has(type.group), `${type.id} has a group`);
      assert.ok(type.warrantyMonths >= 0 && type.warrantyMonths <= 120, `${type.id} warranty is plausible`);
      if (type.service) assert.ok(type.service.everyDays > 0, `${type.id} service interval is positive`);
    }
  });

  it('has something in every group, for home and for business', () => {
    for (const group of REGISTRY_GROUPS) assert.ok(typesIn(group.id).length > 0, `${group.id} is not empty`);
    assert.ok(groupsIn('home').length >= 6);
    assert.ok(groupsIn('business').length >= 6);
  });

  it('keeps business types apart from home types and gives them an asset tag and cost centre', () => {
    for (const group of groupsIn('business')) {
      for (const type of typesIn(group.id)) {
        assert.ok(type.specs.includes('Asset tag') && type.specs.includes('Cost centre'), `${type.id} can be tracked`);
      }
    }
    assert.ok(!findType('fridge')?.specs.includes('Asset tag'));
  });

  it('covers the everyday things people register', () => {
    for (const id of ['fridge', 'freezer', 'blender', 'laptop', 'phone', 'tv', 'washer', 'aircon']) {
      assert.ok(findType(id), `${id} is registered`);
    }
  });
});

describe('describeType', () => {
  it('says what will be prefilled in plain words', () => {
    assert.equal(describeType(findType('fridge')!), 'Warranty 2 yr · service yearly');
    assert.equal(describeType(findType('biz-extinguisher')!), 'Warranty 1 yr · service every 6 mo');
    assert.equal(describeType(findType('blender')!), 'Warranty 2 yr');
    assert.equal(describeType(findType('art')!), 'No warranty');
  });
});

describe('searchTypes', () => {
  it('finds a type by its name, an alternative word or its group, within one segment', () => {
    assert.ok(searchTypes('fridge', 'home').some((type) => type.id === 'fridge'));
    assert.ok(searchTypes('refrigerator', 'home').some((type) => type.id === 'fridge'));
    assert.ok(searchTypes('iphone', 'home').some((type) => type.id === 'phone'));
    assert.ok(searchTypes('kitchen', 'home').length > 3);
  });

  it('searches both segments when none is given', () => {
    assert.ok(searchTypes('forklift').some((type) => type.id === 'biz-forklift'));
    assert.ok(searchTypes('fridge').some((type) => type.id === 'fridge'));
  });

  it('does not leak business types into home results, or the other way round', () => {
    assert.ok(searchTypes('forklift', 'business').length > 0);
    assert.equal(searchTypes('forklift', 'home').length, 0);
    assert.ok(!searchTypes('fridge', 'business').some((type) => type.id === 'fridge'));
  });

  it('matches nothing for an empty query and requires every word to match', () => {
    assert.deepEqual(searchTypes('   ', 'home'), []);
    assert.equal(searchTypes('fridge forklift', 'home').length, 0);
  });
});

describe('typeFromWords', () => {
  it('names a blender from the product words, and does not call headphones a phone', () => {
    assert.equal(typeFromWords('Ninja BlendBoss Personal Smoothie Blender')?.id, 'blender');
    assert.equal(typeFromWords('Sony WH-1000XM6 Headphones')?.id, 'headphones');
    assert.equal(typeFromWords('Amazon'), undefined);
  });
});

describe('kindLabel', () => {
  it('labels an item by its type, or its category when it has none', () => {
    assert.equal(kindLabel(asset({ category: 'appliances', itemType: 'blender' })), 'Blender');
    assert.equal(kindLabel(asset({ category: 'bags' })), 'Bags, Luggage & Leather');
  });
});

describe('registry categories', () => {
  it('files every type under one of the current categories', () => {
    for (const type of REGISTRY_TYPES) assert.ok(ASSET_CATEGORIES.includes(type.category), `${type.id} has a current category`);
  });
});

describe('registry decks', () => {
  it('files business types in the business deck and household types in the personal deck', () => {
    for (const type of REGISTRY_TYPES) {
      const segment = findGroup(type.group)?.segment;
      const expected = segment === 'business' ? 'business' : 'personal';
      assert.equal(deckOf(type.category), expected, `${type.id} sits in the ${expected} deck`);
    }
  });

  it('files art under Art & Collectibles, with its own type distinct from other collectibles', () => {
    assert.equal(findType('art')?.category, 'collectibles');
    assert.equal(findType('collectible')?.category, 'collectibles');
    assert.notEqual(findType('art')?.label, findType('collectible')?.label);
    assert.ok(searchTypes('painting', 'home').some((type) => type.id === 'art'));
    assert.ok(!searchTypes('painting', 'home').some((type) => type.id === 'collectible'));
    assert.ok(searchTypes('memorabilia', 'home').some((type) => type.id === 'collectible'));
  });

  it('gives every category in both decks at least one registered type', () => {
    const used = new Set(REGISTRY_TYPES.map((type) => type.category));
    for (const category of ASSET_CATEGORIES) assert.ok(used.has(category), `${category} has a type to add`);
  });
});

describe('applyRegistryType', () => {
  it('prefills a form from the type and still produces a valid asset once the owner fills the rest', () => {
    const type = findType('fridge')!;
    const values = applyRegistryType(emptyFormValues(), type);

    assert.equal(values.itemType, 'fridge');
    assert.equal(values.category, 'appliances');
    assert.equal(values.location, 'Kitchen');
    assert.equal(values.maintenanceIntervalDays, '365');
    assert.deepEqual(values.specs.map((row) => row.key), ['Capacity (L)', 'Energy rating']);

    const result = toAssetInput({
      ...values,
      photoUri: 'file:///fridge.jpg',
      name: 'Samsung fridge',
      brand: 'Samsung',
      modelNumber: 'SRF',
      purchasePrice: '1800',
      // A record is always filed somewhere, so the owner picks one before it can save.
      recordClass: 'personal',
    });
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.input.itemType, 'fridge');
      assert.equal(result.input.maintenanceIntervalDays, 365);
      assert.ok(result.input.nextServiceDate);
    }
  });

  it('clears the service fields for a type with no routine service', () => {
    const values = applyRegistryType(
      { ...emptyFormValues(), maintenanceIntervalDays: '90', serviceNotes: 'old' },
      findType('blender')!
    );
    assert.equal(values.maintenanceIntervalDays, '');
  });
});
