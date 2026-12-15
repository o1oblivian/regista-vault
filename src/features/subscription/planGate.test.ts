import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { activateAccount } from '@/db/accountScope';
import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { countStarterItems } from '@/db/repositories/starterItems';
import { STARTER_ITEM_LIMIT } from '@/domain/subscription/tiers';
import { createTestDb } from '@/test/sqliteTestDb';

import {
  PLAN_NEEDED_NOTICE,
  itemRoom,
  planGate,
  planNeededCopy,
  starterItemsLeft,
  type PlanGateInput,
} from './planGate';

const PLAN = { tierId: 'RESIDENTIAL_SINGLE' };

function input(overrides: Partial<PlanGateInput>): PlanGateInput {
  return { authStatus: 'signedIn', plan: null, canChoose: true, itemCount: 0, ...overrides };
}

describe('plan gate for saving items', () => {
  it('gives six free items, then needs a plan for the 7th', () => {
    assert.equal(STARTER_ITEM_LIMIT, 6);
    for (const itemCount of [0, 1, 5]) assert.equal(planGate(input({ itemCount })), 'open');
    for (const itemCount of [6, 7, 40]) assert.equal(planGate(input({ itemCount })), 'needed');
  });

  it('applies the same limit when nobody is signed in, so signing out is no way round it', () => {
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: 5 })), 'open');
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: 6 })), 'needed');
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: 99 })), 'needed');
  });

  it('lets an account with a plan save without limit', () => {
    assert.equal(planGate(input({ plan: PLAN, itemCount: 500 })), 'open');
  });

  it('waits rather than flashing the plan prompt while the session, plan or items load', () => {
    assert.equal(planGate(input({ authStatus: 'loading', itemCount: 9 })), 'checking');
    assert.equal(planGate(input({ plan: undefined, itemCount: 9 })), 'checking');
    assert.equal(planGate(input({ itemCount: undefined })), 'checking');
  });

  it('never locks people out in a build where no plan can be chosen', () => {
    assert.equal(planGate(input({ canChoose: false, itemCount: 99 })), 'open');
    assert.equal(planGate(input({ authStatus: 'signedOut', canChoose: false, itemCount: 99 })), 'open');
  });

  it('counts the free items left', () => {
    assert.equal(starterItemsLeft(0), STARTER_ITEM_LIMIT);
    assert.equal(starterItemsLeft(STARTER_ITEM_LIMIT + 3), 0);
  });

  it('leaves room for a bulk import only up to the free items, unless there is a plan', () => {
    assert.equal(itemRoom({ hasPlan: false, limitApplies: true, itemCount: 2 }), STARTER_ITEM_LIMIT - 2);
    assert.equal(itemRoom({ hasPlan: false, limitApplies: true, itemCount: 9 }), 0);
    assert.equal(itemRoom({ hasPlan: true, limitApplies: true, itemCount: 9 }), Number.POSITIVE_INFINITY);
    assert.equal(itemRoom({ hasPlan: false, limitApplies: false, itemCount: 9 }), Number.POSITIVE_INFINITY);
  });

  it('says what is needed, in the order the person has to do it', () => {
    assert.match(planNeededCopy(true).action, /plan/i);
    assert.match(planNeededCopy(false).action, /account/i);
    for (const copy of [planNeededCopy(true), planNeededCopy(false)]) {
      assert.match(copy.message, new RegExp(`${STARTER_ITEM_LIMIT} free items`));
      assert.match(copy.message, /stays on screen/);
    }
    assert.match(PLAN_NEEDED_NOTICE, new RegExp(`${STARTER_ITEM_LIMIT} free items`));
  });

  it('says a restore from the Bin needs the same plan, and that the item waits there', () => {
    for (const signedIn of [true, false]) {
      const copy = planNeededCopy(signedIn, 'restore');
      assert.match(copy.title, /restore/i);
      assert.match(copy.message, new RegExp(`${STARTER_ITEM_LIMIT} free items`));
      assert.match(copy.message, /stays in the Bin/);
      assert.doesNotMatch(copy.message, /stays on screen/);
      assert.equal(copy.action, planNeededCopy(signedIn).action);
    }
  });
});

describe('the free items on this phone', () => {
  async function phone() {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    const insert = raw.prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at, owner_id)
       VALUES (?, ?, 'Acme', 'M1', 'appliances', 1000, '2026-01-01', '2028-01-01', '', 'Kitchen', ?, ?, ?)`
    );
    return { db, raw, add: (id: string, owner: string | null) => insert.run(id, id, 1, 1, owner) };
  }

  it('counts every live item on the phone, whoever owns it, and not the samples', async () => {
    const { db, raw, add } = await phone();
    add('mine-1', 'a@example.com');
    add('mine-2', 'a@example.com');
    add('theirs', 'b@example.com');
    add('local', null);
    add('seed-sample-tv', null);
    add('demo-sample', null);
    add('binned', 'a@example.com');
    raw.prepare("UPDATE assets SET deleted_at = 5 WHERE id = 'binned'").run();
    assert.equal(await countStarterItems(db), 4);
  });

  it('is not reset by signing out or by signing in as someone else', async () => {
    const { db, add } = await phone();
    const owner = 'free-tier@example.com';
    await activateAccount(db, owner);
    for (let n = 1; n <= STARTER_ITEM_LIMIT; n += 1) add(`item-${n}`, owner);
    const gate = async () => planGate(input({ itemCount: await countStarterItems(db) }));
    assert.equal(await gate(), 'needed');

    await activateAccount(db, null);
    assert.equal(await gate(), 'needed');

    await activateAccount(db, 'someone-else@example.com');
    assert.equal(await gate(), 'needed');
  });

  it('opens again when an item is binned, since the phone is back under six', async () => {
    const { db, raw, add } = await phone();
    for (let n = 1; n <= STARTER_ITEM_LIMIT; n += 1) add(`item-${n}`, null);
    assert.equal(await countStarterItems(db), STARTER_ITEM_LIMIT);
    raw.prepare("UPDATE assets SET deleted_at = 5 WHERE id = 'item-1'").run();
    assert.equal(planGate(input({ itemCount: await countStarterItems(db) })), 'open');
  });
});
