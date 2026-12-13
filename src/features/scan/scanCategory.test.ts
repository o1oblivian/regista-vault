import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';

import { resolveScan } from './scanResolution';
import { type ScanDeps } from './scanTypes';

function depsFor(listing: Partial<OnlineProduct>): ScanDeps {
  return {
    lookupBarcode: async () => ({ id: '4548736134133', title: 'Product', brand: '', model: '', categoryPath: '', ...listing }),
    fetchPage: async () => null,
    lookupCatalog: async () => null,
    searchProducts: async () => [],
  };
}

describe('category from a scan', () => {
  it('files a clear listing under its category', async () => {
    const scan = await resolveScan(
      '4548736134133',
      depsFor({ title: 'Sony WH-1000XM5 Wireless Headphones', brand: 'Sony', model: 'WH1000XM5B', categoryPath: 'Electronics > Audio' })
    );
    assert.equal(scan.category, 'audio');
  });

  it('files a product by the model line the listing names, not the first keyword in it', async () => {
    const scan = await resolveScan('4548736134133', depsFor({ title: 'Apple iPhone 15 Case Silicone MagSafe', brand: 'Apple' }));
    assert.equal(scan.category, 'accessories');
  });

  it('leaves the category for the owner when two are as likely as each other', async () => {
    const scan = await resolveScan(
      '4548736134133',
      depsFor({ title: 'Yeti Rambler Tumbler 30 oz', brand: 'Yeti', categoryPath: 'Kitchen & Dining > Drinkware' })
    );
    assert.equal(scan.category, undefined);
    assert.match(scan.categoryHint?.listing ?? '', /Drinkware/);
  });

  it('files a product where the owner filed it before, even when the name says nothing', async () => {
    const scan = await resolveScan('4548736134133', depsFor({ title: 'Thing 42', ownCategory: 'fitness' }));
    assert.equal(scan.category, 'fitness');
    assert.equal(scan.categoryHint?.remembered, 'fitness');
  });

  it('offers no hint when the scan knows nothing about the kind of item', async () => {
    const scan = await resolveScan('4548736134133', { ...depsFor({}), lookupBarcode: async () => null });
    assert.equal(scan.category, undefined);
    assert.equal(scan.categoryHint, undefined);
  });
});
