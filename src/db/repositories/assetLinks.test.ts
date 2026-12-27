import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CHILD_LINK_ERROR, MISSING_PARENT_ERROR, SELF_LINK_ERROR } from '@/domain/assets/linking';
import { createTestDb } from '@/test/sqliteTestDb';
import type { NewAssetInput } from '@/types/asset';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { clearAccessoryLinks, listLinkedAccessories, setAssetParent } from './assetLinks';
import { insertAssetRow } from './assetRow';

const NOW = 1_800_000_000_000;

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const insert = raw.prepare(
    `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
      warranty_end_date, photo_uri, location, created_at, updated_at)
     VALUES (?, ?, 'Samsung', 'SM-S938BZKAATS', ?, 179900, '2026-01-01', '2028-01-01', '', 'Home', ?, ?)`
  );
  insert.run('phone', 'Galaxy S25 Ultra', 'electronics', NOW, NOW);
  insert.run('case', 'Clear case', 'accessories', NOW + 1, NOW + 1);
  insert.run('grip', 'Phone grip', 'accessories', NOW + 2, NOW + 2);
  return { db, raw };
}

const cable: NewAssetInput = {
  name: 'USB-C cable',
  brand: 'Samsung',
  modelNumber: '',
  category: 'accessories',
  purchasePrice: 29,
  currency: 'AUD',
  purchaseDate: '2026-01-01',
  warrantyEndDate: '2027-01-01',
  photoUrl: '',
  location: 'Home',
  specs: {},
};

describe('accessory links in the library', () => {
  it('links an accessory, lists it under the main item, and unlinks without deleting it', async () => {
    const { db } = await setup();

    await setAssetParent(db, 'case', 'phone');
    const linked = (await listLinkedAccessories(db, 'phone'))[0];
    assert.equal(linked?.id, 'case');
    assert.equal(linked?.parentAssetId, 'phone');

    await setAssetParent(db, 'case', null);
    assert.deepEqual(await listLinkedAccessories(db, 'phone'), []);
  });

  it('refuses a self link, a link to its own accessory, and a missing main item', async () => {
    const { db } = await setup();
    await setAssetParent(db, 'case', 'phone');
    await setAssetParent(db, 'grip', 'case');

    await assert.rejects(() => setAssetParent(db, 'phone', 'phone'), new Error(SELF_LINK_ERROR));
    await assert.rejects(() => setAssetParent(db, 'phone', 'case'), new Error(CHILD_LINK_ERROR));
    await assert.rejects(() => setAssetParent(db, 'phone', 'grip'), new Error(CHILD_LINK_ERROR));
    await assert.rejects(() => setAssetParent(db, 'case', 'missing'), new Error(MISSING_PARENT_ERROR));
    assert.deepEqual((await listLinkedAccessories(db, 'phone')).map((asset) => asset.id), ['case'], 'a refused change leaves the old link');
  });

  it('clears the link on accessories when a main item is removed, without touching the accessories', async () => {
    const { db } = await setup();
    await setAssetParent(db, 'case', 'phone');
    await setAssetParent(db, 'grip', 'case');

    await clearAccessoryLinks(db, 'phone', NOW + 100);

    assert.deepEqual(await listLinkedAccessories(db, 'phone'), []);
    assert.deepEqual((await listLinkedAccessories(db, 'case')).map((asset) => asset.id), ['grip']);
  });

  it('writes the main-item link on insert, and leaves it null when absent', async () => {
    const { db, raw } = await setup();
    await insertAssetRow(db, 'cable', { ...cable, parentAssetId: 'phone' }, '', undefined);
    await insertAssetRow(db, 'lone', cable, '', undefined);

    const read = (id: string) =>
      raw.prepare('SELECT parent_asset_id FROM assets WHERE id = ?').get(id) as { parent_asset_id: string | null } | undefined;
    assert.equal(read('cable')?.parent_asset_id, 'phone');
    assert.equal(read('lone')?.parent_asset_id, null);
  });
});
