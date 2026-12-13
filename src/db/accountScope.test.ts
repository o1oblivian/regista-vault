import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { listMaintenance } from '@/db/repositories/maintenance';
import { getAccountType, setAccountType } from '@/db/repositories/preferences';
import { assignWorkspace } from '@/services/sync/workspaceService';
import { createTestDb } from '@/test/sqliteTestDb';

import { activateAccount, assetVisible, documentVisible } from './accountScope';

/** The two accounts that must never see each other's items. */
const PATHIK = 'pathik23@yahoo.com';
const PATEL = 'patelyaar_4u@yahoo.co.in';

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const asset = (id: string, owner: string | null, workspace: string | null) =>
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at, owner_id, workspace_id)
         VALUES (?, 'Lamp', 'Acme', 'L1', 'tech', 1000, '2026-01-01', '2028-01-01', '', 'Home', 5000, 5000, ?, ?)`
      )
      .run(id, owner, workspace);
  const ownerOf = (id: string) =>
    (raw.prepare('SELECT owner_id AS o FROM assets WHERE id = ?').get(id) as { o: string | null }).o;
  const workspaceOf = (id: string) =>
    (raw.prepare('SELECT workspace_id AS w FROM assets WHERE id = ?').get(id) as { w: string | null }).w;
  // The same predicate listAssets and getAsset use. Those repositories also import media storage, which the
  // node test runner cannot load, so the query is run here directly.
  const names = async () =>
    (
      await db.getAllAsync<{ id: string }>(
        `SELECT id FROM assets WHERE deleted_at IS NULL AND ${assetVisible()} ORDER BY id`
      )
    ).map((item) => item.id);
  const visible = async (id: string) =>
    (
      await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM assets WHERE id = ? AND deleted_at IS NULL AND ${assetVisible()}`,
        [id]
      )
    )?.id ?? null;
  return { db, raw, asset, ownerOf, workspaceOf, names, visible };
}

describe('per-account items', () => {
  it('hides one account from the other, and shows nothing of theirs while signed out', async () => {
    const t = await setup();
    t.asset('pathik-lamp', PATHIK, 'ws-pathik');
    t.asset('patel-drill', PATEL, 'ws-patel');
    t.asset('demo-1', null, null);

    await activateAccount(t.db, PATHIK);
    assert.deepEqual(await t.names(), ['demo-1', 'pathik-lamp']);
    assert.deepEqual(await listMaintenance(t.db), []);
    const counts = await t.db.getFirstAsync<{ assets: number }>(
      `SELECT
         (SELECT COUNT(*) FROM assets WHERE deleted_at IS NULL AND ${assetVisible()}) AS assets,
         (SELECT COUNT(*) FROM documents d LEFT JOIN assets a ON a.id = d.asset_id
            WHERE d.deleted_at IS NULL AND (d.asset_id IS NULL OR a.deleted_at IS NULL) AND ${documentVisible()}) AS documents`
    );
    assert.equal(counts?.assets, 2);
    assert.equal(await t.visible('patel-drill'), null);

    await activateAccount(t.db, PATEL);
    assert.deepEqual(await t.names(), ['demo-1', 'patel-drill']);
    assert.equal(await t.visible('pathik-lamp'), null);

    await activateAccount(t.db, null);
    assert.deepEqual(await t.names(), ['demo-1']);
  });

  it('gives unowned rows to the first account, and a shared workspace stays visible to both members', async () => {
    const t = await setup();
    t.asset('loose', null, null);
    t.asset('patel-owned', null, 'ws-patel');
    t.raw.prepare(`INSERT INTO app_meta (key, value) VALUES ('sync.workspace.${PATEL}', 'ws-patel')`).run();
    t.asset('shared-saw', PATHIK, 'ws-shared');

    await activateAccount(t.db, PATHIK);
    assert.equal(t.ownerOf('loose'), PATHIK);
    assert.equal(t.ownerOf('patel-owned'), PATEL, 'a remembered workspace is not claimed by whoever signs in first');

    await activateAccount(t.db, null);
    t.asset('added-signed-out', null, null);
    await activateAccount(t.db, PATEL);
    assert.equal(t.ownerOf('loose'), PATHIK);
    assert.equal(t.ownerOf('added-signed-out'), null);
    assert.equal((await t.names()).includes('loose'), false);
    assert.equal((await t.names()).includes('added-signed-out'), false);

    await assignWorkspace(t.db, 'ws-patel', PATEL);
    assert.equal(t.workspaceOf('added-signed-out'), null, 'the other account does not pick up rows added while signed out');

    t.raw.prepare(`INSERT OR REPLACE INTO app_meta (key, value) VALUES ('sync.active_workspace', 'ws-shared')`).run();
    assert.equal((await t.names()).includes('shared-saw'), true);

    await activateAccount(t.db, PATHIK);
    assert.equal(t.ownerOf('added-signed-out'), PATHIK);
    assert.equal((await t.names()).includes('added-signed-out'), true);
  });

  it('stamps the signed-in account onto a new row, and keeps account type apart', async () => {
    const t = await setup();
    await setAccountType(t.db, 'business');
    await activateAccount(t.db, PATHIK);
    assert.equal(await getAccountType(t.db), 'business');

    t.raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at)
         VALUES ('new-lamp', 'Lamp', 'Acme', 'L1', 'tech', 1000, '2026-01-01', '2028-01-01', '', 'Home', 6000, 6000)`
      )
      .run();
    assert.equal(t.ownerOf('new-lamp'), PATHIK);

    await activateAccount(t.db, PATEL);
    assert.equal(await getAccountType(t.db), 'personal');
    await setAccountType(t.db, 'business');
    await activateAccount(t.db, PATHIK);
    await setAccountType(t.db, 'personal');
    await activateAccount(t.db, PATEL);
    assert.equal(await getAccountType(t.db), 'business');
    await activateAccount(t.db, PATHIK);
    assert.equal(await getAccountType(t.db), 'personal');
  });
});
