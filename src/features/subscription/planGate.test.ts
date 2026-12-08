import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { activateAccount, assetVisible } from '@/db/accountScope';
import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/sqliteTestDb';

import { STARTER_ITEM_LIMIT, planGate, starterItemCount, starterItemsLeft } from './planGate';

const PLAN = { tierId: 'RESIDENTIAL_SINGLE' };
const USED_UP = STARTER_ITEM_LIMIT;

describe('plan gate for adding items', () => {
  it('lets a signed-in account with no plan add until the starter allowance is used', () => {
    assert.equal(STARTER_ITEM_LIMIT, 6);
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: 0 }), 'open');
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: 5 }), 'open');
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: USED_UP - 1 }), 'open');
  });

  it('opens the plan wall when adding would be the 7th item', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: 6 }), 'needed');
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: STARTER_ITEM_LIMIT }), 'needed');
  });

  it('asks for a plan once the allowance is used', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: USED_UP }), 'needed');
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: USED_UP + 20 }), 'needed');
  });

  it('lets an account with a plan add without limit', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: PLAN, canChoose: true, itemCount: 500 }), 'open');
  });

  it('waits rather than flashing the plan screen while the session, plan or items load', () => {
    assert.equal(planGate({ authStatus: 'loading', plan: null, canChoose: true, itemCount: 9 }), 'checking');
    assert.equal(planGate({ authStatus: 'signedIn', plan: undefined, canChoose: true, itemCount: 9 }), 'checking');
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: undefined }), 'checking');
  });

  it('leaves a phone with nobody signed in alone, since a plan needs an account', () => {
    assert.equal(planGate({ authStatus: 'signedOut', plan: null, canChoose: true, itemCount: 99 }), 'open');
  });

  it('never locks people out in a build where no plan can be chosen', () => {
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: false, itemCount: 99 }), 'open');
  });

  it('does not spend the starter allowance on the sample collection', () => {
    assert.equal(starterItemCount([{ id: 'seed-1' }, { id: 'demo-2' }, { id: 'real' }]), 1);
  });

  it('counts the free items left', () => {
    assert.equal(starterItemsLeft(0), STARTER_ITEM_LIMIT);
    assert.equal(starterItemsLeft(STARTER_ITEM_LIMIT + 3), 0);
  });

  it('lets a signed-in account keep six of its own items, then requires a plan for the next add', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    const owner = 'free-tier@example.com';
    await activateAccount(db, owner);
    const insert = raw.prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at, owner_id)
       VALUES (?, ?, 'Acme', 'M1', 'appliances', 1000, '2026-01-01', '2028-01-01', '', 'Kitchen', ?, ?, ?)`
    );
    for (let n = 1; n <= STARTER_ITEM_LIMIT; n += 1) {
      insert.run(`item-${n}`, `Item ${n}`, n, n, owner);
    }
    insert.run('demo-sample', 'Sample blender', 1, 1, null);
    insert.run('seed-sample', 'Sample kettle', 1, 1, null);
    insert.run('other-account', 'Someone else', 1, 1, 'other@example.com');

    const visible = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM assets WHERE deleted_at IS NULL AND ${assetVisible()} ORDER BY id`
    );
    const count = starterItemCount(visible);
    assert.equal(count, STARTER_ITEM_LIMIT);
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: count - 1 }), 'open');
    assert.equal(planGate({ authStatus: 'signedIn', plan: null, canChoose: true, itemCount: count }), 'needed');
    assert.equal(planGate({ authStatus: 'signedIn', plan: { tierId: 'RESIDENTIAL_SINGLE' }, canChoose: true, itemCount: count }), 'open');

    const stillThere = await db.getFirstAsync<{ id: string; name: string }>(
      `SELECT id, name FROM assets WHERE id = ? AND deleted_at IS NULL AND ${assetVisible()}`,
      ['item-6']
    );
    assert.equal(stillThere?.id, 'item-6');
    assert.equal(stillThere?.name, 'Item 6');
    assert.equal(visible.some((item) => item.id === 'other-account'), false);
  });
});
