import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isSampleId } from '@/domain/assets/sampleItems';
import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { loadSampleItems } from './sampleItems';
import { countStarterItems } from './starterItems';

const TODAY = '2026-12-13';

type Raw = ReturnType<typeof createTestDb>['raw'];

async function freshDb() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  return { db, raw };
}

function insertRealItem(raw: Raw) {
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES ('real-1', 'My lamp', 'Brand', 'M1', 'furniture', 12000, '2026-01-01', '2028-01-01', '', 'Lounge', 1, 1)`
    )
    .run();
}

const ids = (raw: Raw) => (raw.prepare('SELECT id FROM assets ORDER BY id').all() as { id: string }[]).map((row) => row.id);

describe('loadSampleItems', () => {
  it("adds four sample items next to the owner's own", async () => {
    const { db, raw } = await freshDb();
    insertRealItem(raw);
    assert.equal(await loadSampleItems(db, 'AUD', TODAY), 4);

    const all = ids(raw);
    assert.equal(all.length, 5);
    assert.equal(all.filter(isSampleId).length, 4);
    const tv = raw.prepare("SELECT purchase_price_cents AS cents, currency, category FROM assets WHERE id = 'seed-sample-tv'").get() as {
      cents: number;
      currency: string;
      category: string;
    };
    assert.deepEqual({ ...tv }, { cents: 119_900, currency: 'AUD', category: 'electronics' });
  });

  it('gives each sample a cover and three more photos, and replaces them cleanly on a second load', async () => {
    const { db, raw } = await freshDb();
    await loadSampleItems(db, 'AUD', TODAY);
    await loadSampleItems(db, 'AUD', TODAY);

    const cover = raw.prepare("SELECT photo_uri AS uri FROM assets WHERE id = 'seed-sample-drill'").get() as { uri: string };
    assert.equal(cover.uri, 'sample-photo:drill-1');
    const more = raw
      .prepare("SELECT uri FROM asset_photos WHERE asset_id = 'seed-sample-drill' ORDER BY position")
      .all() as { uri: string }[];
    assert.deepEqual(more.map((row) => row.uri), ['sample-photo:drill-2', 'sample-photo:drill-3', 'sample-photo:drill-4']);
    const total = raw.prepare("SELECT COUNT(*) AS n FROM asset_photos WHERE asset_id LIKE 'seed-sample-%'").get() as { n: number };
    assert.equal(total.n, 12);
  });

  it('does not use up the free items', async () => {
    const { db, raw } = await freshDb();
    insertRealItem(raw);
    await loadSampleItems(db, 'AUD', TODAY);
    assert.equal(await countStarterItems(db), 1);
  });

  it('keeps samples out of a shared home, so they are never synced', async () => {
    const { db, raw } = await freshDb();
    // With a shared home switched on, the owner's own items join it and are synced. Samples stay out of it.
    raw.prepare("INSERT INTO app_meta (key, value) VALUES ('sync.active_workspace', 'w1')").run();
    insertRealItem(raw);
    await loadSampleItems(db, 'AUD', TODAY);
    const workspaceOf = (id: string) => (raw.prepare('SELECT workspace_id AS w FROM assets WHERE id = ?').get(id) as { w: string | null }).w;
    assert.equal(workspaceOf('real-1'), 'w1');
    for (const slug of ['coffee', 'tv', 'headphones', 'drill']) assert.equal(workspaceOf(`seed-sample-${slug}`), null);
  });

  it('loads twice without doubling, even after one was binned, and leaves the owner\'s items alone', async () => {
    const { db, raw } = await freshDb();
    insertRealItem(raw);
    await loadSampleItems(db, 'AUD', TODAY);
    raw.prepare("UPDATE assets SET deleted_at = 1 WHERE id = 'seed-sample-tv'").run();
    assert.equal(await loadSampleItems(db, 'USD', TODAY), 4);

    assert.equal(ids(raw).length, 5);
    const live = raw.prepare("SELECT COUNT(*) AS n FROM assets WHERE id LIKE 'seed-%' AND deleted_at IS NULL AND currency = 'USD'").get() as { n: number };
    assert.equal(live.n, 4);
    assert.ok(ids(raw).includes('real-1'));
  });
});
