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
  STARTER_SOFT_NUDGE_AT,
  allowanceReached,
  approachingAllowance,
  itemRoom,
  planApproachingNotice,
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
  it('gives fifteen free items, then needs a plan for the next one', () => {
    assert.equal(STARTER_ITEM_LIMIT, 15);
    for (const itemCount of [0, 1, STARTER_ITEM_LIMIT - 1]) assert.equal(planGate(input({ itemCount })), 'open');
    for (const itemCount of [STARTER_ITEM_LIMIT, STARTER_ITEM_LIMIT + 1, 40]) assert.equal(planGate(input({ itemCount })), 'needed');
  });

  it('applies the same limit to a guest, and never from a count that is not a real number', () => {
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: 0 })), 'open');
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: STARTER_ITEM_LIMIT - 1 })), 'open');
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: STARTER_ITEM_LIMIT })), 'needed');
    assert.equal(planGate(input({ authStatus: 'signedOut', itemCount: 99 })), 'needed');
    assert.equal(allowanceReached(0), false);
    assert.equal(allowanceReached(STARTER_ITEM_LIMIT - 1), false);
    assert.equal(allowanceReached(STARTER_ITEM_LIMIT), true);
    assert.equal(allowanceReached(Number.NaN), false);
    assert.equal(planGate(input({ itemCount: Number.NaN })), 'open');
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

  it('nudges quietly from ten free items until the hard limit', () => {
    assert.equal(STARTER_SOFT_NUDGE_AT, 10);
    assert.equal(approachingAllowance(9), false);
    assert.equal(approachingAllowance(10), true);
    assert.equal(approachingAllowance(14), true);
    assert.equal(approachingAllowance(15), false);
    assert.match(planApproachingNotice(10), /5 free items left/);
    assert.match(planApproachingNotice(14), /One free item left/);
  });

  it('leaves room for a bulk import only up to the free items, unless there is a plan', () => {
    assert.equal(itemRoom({ hasPlan: false, limitApplies: true, itemCount: 2 }), STARTER_ITEM_LIMIT - 2);
    assert.equal(itemRoom({ hasPlan: false, limitApplies: true, itemCount: STARTER_ITEM_LIMIT }), 0);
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

  it('counts live items in the vault, not samples, the bin, hidden rows or tombstones', async () => {
    const { db, raw, add } = await phone();
    add('mine-1', 'a@example.com');
    add('mine-2', 'a@example.com');
    add('theirs', 'b@example.com');
    add('local', null);
    add('seed-sample-tv', null);
    add('demo-sample', null);
    add('binned', null);
    raw.prepare("UPDATE assets SET deleted_at = 5 WHERE id = 'binned'").run();
    raw.prepare("INSERT INTO deleted_records (table_name, record_id, deleted_at) VALUES ('assets', 'gone', 5)").run();
    // Nobody is signed in, so another account's rows are not in the vault. One live unowned item is.
    assert.equal(await countStarterItems(db), 1);

    await activateAccount(db, 'a@example.com');
    // Signing in claims the unowned row, and this account's two items are in the vault. The other account's is not.
    assert.equal(await countStarterItems(db), 3);
  });

  it('is zero for a guest whose vault is empty, and returns when that account signs back in', async () => {
    const { db, add } = await phone();
    const owner = 'free-tier@example.com';
    await activateAccount(db, owner);
    for (let n = 1; n <= STARTER_ITEM_LIMIT; n += 1) add(`item-${n}`, owner);
    const gate = async (authStatus: 'signedIn' | 'signedOut') =>
      planGate(input({ authStatus, itemCount: await countStarterItems(db) }));
    assert.equal(await gate('signedIn'), 'needed');

    await activateAccount(db, null);
    assert.equal(await countStarterItems(db), 0);
    assert.equal(await gate('signedOut'), 'open');

    await activateAccount(db, 'someone-else@example.com');
    assert.equal(await countStarterItems(db), 0);
    assert.equal(await gate('signedIn'), 'open');

    await activateAccount(db, owner);
    assert.equal(await countStarterItems(db), STARTER_ITEM_LIMIT);
    assert.equal(await gate('signedIn'), 'needed');
  });

  it('opens again when an item is binned, since the phone is back under the free limit', async () => {
    const { db, raw, add } = await phone();
    for (let n = 1; n <= STARTER_ITEM_LIMIT; n += 1) add(`item-${n}`, null);
    assert.equal(await countStarterItems(db), STARTER_ITEM_LIMIT);
    raw.prepare("UPDATE assets SET deleted_at = 5 WHERE id = 'item-1'").run();
    assert.equal(planGate(input({ itemCount: await countStarterItems(db) })), 'open');
  });
});
