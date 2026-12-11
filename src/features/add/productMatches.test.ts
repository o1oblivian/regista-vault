import assert from 'node:assert/strict';
import { it } from 'node:test';
import { productMatches } from './productMatches';

it('gives selectable, categorized quick matches before or without any network answer', () => {
  for (const [query, brand, category] of [
    ['iphone', 'Apple', 'electronics'], ['apple iphone', 'Apple', 'electronics'], ['MacBook', 'Apple', 'tech'],
    ['iPad', 'Apple', 'electronics'], ['Samsung Galaxy', 'Samsung', 'electronics'], ['lg television', 'LG', 'electronics'],
    ['LG TV', 'LG', 'electronics'], ['LG', 'LG', 'electronics'], ['Sony', 'Sony', 'cameras'],
    ['Dyson vacuum', 'Dyson', 'appliances'], ['Bosch dishwasher', 'Bosch', 'appliances'],
    ['Bosch drill', 'Bosch', 'machinery'], ['Makita', 'Makita', 'machinery'],
  ]) {
    assert.ok(productMatches(query).some(m => 'local' in m && m.local.brand === brand &&
      m.local.category === category && m.local.warrantyMonths > 0), query);
  }
  assert.deepEqual(productMatches(' '), []);
  assert.deepEqual(productMatches('zzzznonexistent'), []);
});

it('adds distinct live models and keeps a barcode for a duplicate built-in model', () => {
  const phone = { id: '0123456789012', title: 'iPhone 16 Pro', brand: 'Apple', model: '', categoryPath: '' };
  const other = { ...phone, id: 'wd:Q123', title: 'iPhone 7' };
  const before = productMatches('iphone');
  const after = productMatches('iphone', [phone, other, other]);
  assert.equal(after.length, before.length + 1);
  assert.ok(after.some(m => 'live' in m && m.live.id === phone.id));
  assert.ok(after.some(m => 'local' in m && m.local.modelName === 'iPhone 16 Pro Max'));
});
