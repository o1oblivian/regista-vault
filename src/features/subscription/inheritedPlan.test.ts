import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { activateSubscription, getActiveSubscription } from '@/db/repositories/subscriptions';
import { createTestDb } from '@/test/sqliteTestDb';

import { inheritedPlanLabel, readInheritedTier, syncInheritedSubscription } from './inheritedPlan';

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const rows = (ownerId: string) =>
    (raw.prepare('SELECT COUNT(*) AS n FROM subscriptions WHERE owner_id = ?').get(ownerId) as { n: number }).n;
  return { db, rows };
}

describe('inherited household plans', () => {
  it('stores Residential Duo for a linked partner and does not add another row on the next sync', async () => {
    const t = await setup();
    await syncInheritedSubscription(t.db, 'partner', 'RESIDENTIAL_DUO');
    const plan = await getActiveSubscription(t.db, 'partner');
    assert.equal(plan?.tierId, 'RESIDENTIAL_DUO');
    assert.equal(plan?.name, 'Residential Duo');
    assert.equal(plan?.isActive, true);
    assert.equal(await readInheritedTier(t.db, 'partner'), 'RESIDENTIAL_DUO');
    assert.equal(inheritedPlanLabel('RESIDENTIAL_DUO')?.title, 'Residential Duo · Shared via Owner');

    await syncInheritedSubscription(t.db, 'partner', 'RESIDENTIAL_DUO');
    assert.equal(t.rows('partner'), 1);
    assert.equal((await getActiveSubscription(t.db, 'partner'))?.tierId, 'RESIDENTIAL_DUO');
  });

  it('stores Commercial Fleet for a linked technician', async () => {
    const t = await setup();
    await syncInheritedSubscription(t.db, 'tech', 'INDUSTRIAL_FLEET');
    const plan = await getActiveSubscription(t.db, 'tech');
    assert.equal(plan?.tierId, 'INDUSTRIAL_FLEET');
    assert.equal(plan?.name, 'Commercial Fleet');
    assert.equal(await readInheritedTier(t.db, 'tech'), 'INDUSTRIAL_FLEET');
    assert.equal(inheritedPlanLabel('INDUSTRIAL_FLEET')?.title, 'Commercial Fleet · Shared via Owner');

    await syncInheritedSubscription(t.db, 'tech', 'INDUSTRIAL_FLEET');
    assert.equal(t.rows('tech'), 1);
  });

  it('stores Commercial Solo and clears only an inherited plan when the link ends', async () => {
    const t = await setup();
    await syncInheritedSubscription(t.db, 'crew', 'INDUSTRIAL_SOLO');
    assert.equal((await getActiveSubscription(t.db, 'crew'))?.name, 'Commercial Solo');

    await syncInheritedSubscription(t.db, 'crew', null);
    assert.equal(await getActiveSubscription(t.db, 'crew'), null);
    assert.equal(await readInheritedTier(t.db, 'crew'), null);

    await activateSubscription(t.db, {
      ownerId: 'owner',
      tierId: 'RESIDENTIAL_SINGLE',
      name: 'Residential Solo',
      priceAud: 4.99,
      maxScreens: 1,
      startedAt: '2026-11-01',
      renewsAt: '2026-12-01',
    });
    await syncInheritedSubscription(t.db, 'owner', null);
    assert.equal((await getActiveSubscription(t.db, 'owner'))?.tierId, 'RESIDENTIAL_SINGLE');

    await syncInheritedSubscription(t.db, 'owner', 'RESIDENTIAL_DUO');
    assert.equal((await getActiveSubscription(t.db, 'owner'))?.tierId, 'RESIDENTIAL_SINGLE');
    assert.equal(await readInheritedTier(t.db, 'owner'), null);
  });
});
