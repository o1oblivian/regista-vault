import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { EMPTY_PROFILE_FIELDS } from '@/features/onboarding/profileFields';
import { createTestDb } from '@/test/sqliteTestDb';

import {
  ensureLocalProfile,
  getLocalOnboarding,
  getLocalProfile,
  saveLocalProfile,
  setLocalOnboarding,
} from './profiles';

describe('local profiles', () => {
  it('has no row for an account until one is made, then starts it as not completed with no answers', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    assert.equal(await getLocalOnboarding(db, 'new-user'), null);
    await ensureLocalProfile(db, 'new-user');
    assert.deepEqual(await getLocalProfile(db, 'new-user'), { completed: false, fields: EMPTY_PROFILE_FIELDS });
  });

  it('saves the answers and the completed flag together, and reads them back', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    const fields = {
      accountType: 'commercial',
      commercialTrade: 'plumber',
      crewTier: 'crew',
      planTier: 'commercial_fleet',
    } as const;
    await saveLocalProfile(db, 'u1', fields, true);
    assert.deepEqual(await getLocalProfile(db, 'u1'), { completed: true, fields });
  });

  it('keeps each account on the same phone separate', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    await setLocalOnboarding(db, 'first', true);
    await ensureLocalProfile(db, 'second');
    assert.equal(await getLocalOnboarding(db, 'first'), true);
    assert.equal(await getLocalOnboarding(db, 'second'), false);
  });

  it('does not undo a completed account when a row is ensured again', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    await setLocalOnboarding(db, 'u1', true);
    await ensureLocalProfile(db, 'u1');
    assert.equal(await getLocalOnboarding(db, 'u1'), true);
  });

  it('flips the flag without losing the answers already saved', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    const fields = { accountType: 'residential', commercialTrade: null, crewTier: null, planTier: 'residential_duo' } as const;
    await saveLocalProfile(db, 'u1', fields, true);
    await setLocalOnboarding(db, 'u1', false);
    assert.deepEqual(await getLocalProfile(db, 'u1'), { completed: false, fields });
  });

  it('refuses a value the profile does not allow', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    await ensureLocalProfile(db, 'u1');

    assert.throws(() => raw.prepare(`UPDATE profiles SET account_type = 'dual' WHERE user_id = 'u1'`).run());
    assert.throws(() => raw.prepare(`UPDATE profiles SET crew_tier = 'fleet' WHERE user_id = 'u1'`).run());
    assert.throws(() => raw.prepare(`UPDATE profiles SET plan_tier = 'gold' WHERE user_id = 'u1'`).run());
  });

  it('ignores an empty user id', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    await ensureLocalProfile(db, '');
    await setLocalOnboarding(db, '', true);
    assert.equal(await getLocalOnboarding(db, ''), null);
  });
});

describe('v22 backfill', () => {
  it('marks an account that already owns records complete, and leaves a new one to set up', async () => {
    const { db, raw } = createTestDb();
    // The phone as it was before this change: schema v21, one account with items, one that just signed up.
    await runMigrations(db, MIGRATIONS.slice(0, 21));
    raw.prepare(`INSERT INTO app_meta (key, value) VALUES ('sync.workspace.veteran', 'ws-veteran')`).run();
    raw.prepare(`INSERT INTO app_meta (key, value) VALUES ('sync.workspace.newcomer', 'ws-newcomer')`).run();
    raw.prepare(`INSERT INTO app_meta (key, value) VALUES ('sync.workspace.docsonly', 'ws-docs')`).run();
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
           warranty_end_date, photo_uri, location, created_at, updated_at, workspace_id)
         VALUES ('a1', 'Laptop', 'Apple', 'A1', 'tech', 179900, '2026-01-01', '2028-01-01', '', 'Office', 5000, 5000, 'ws-veteran')`
      )
      .run();
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at, workspace_id) VALUES ('d1', NULL, 'receipt', 'R', 'file://r', 5000, 'ws-docs')`)
      .run();

    await runMigrations(db, MIGRATIONS);

    assert.equal(await getLocalOnboarding(db, 'veteran'), true, 'an account with items keeps its access');
    assert.equal(await getLocalOnboarding(db, 'docsonly'), true, 'an account with documents keeps its access');
    assert.equal(await getLocalOnboarding(db, 'newcomer'), null, 'an account with nothing yet goes through setup');
  });

  it('keeps a completed account completed through the answer columns being added (v23)', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 22));
    raw.prepare(`INSERT INTO profiles (user_id, onboarding_completed, updated_at) VALUES ('veteran', 1, 0)`).run();

    await runMigrations(db, MIGRATIONS);

    assert.deepEqual(await getLocalProfile(db, 'veteran'), { completed: true, fields: EMPTY_PROFILE_FIELDS });
  });

  it('does nothing on a phone with no accounts', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM profiles').get() as { n: number }).n, 0);
  });
});
