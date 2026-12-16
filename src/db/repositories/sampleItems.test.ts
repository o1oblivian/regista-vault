import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isSampleId } from '@/domain/assets/sampleItems';
import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { clearLoadedSamples, dismissSamples, enforceSampleDismissal, loadSampleItems, upgradeSampleItems } from './sampleItems';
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

  it('replaces an older sample that has no studio photo, and leaves a current set alone', async () => {
    const { db, raw } = await freshDb();
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, currency, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at)
         VALUES ('seed-sample-drill', 'Sample cordless drill', '', 'CD-18', 'machinery', 22900, 'AUD', '2026-01-01', '2028-01-01', '', 'Garage', 1, 1)`
      )
      .run();
    await upgradeSampleItems(db, TODAY);
    const drill = raw.prepare("SELECT name, photo_uri AS photo FROM assets WHERE id = 'seed-sample-drill'").get() as { name: string; photo: string };
    assert.equal(drill.name, 'DeWalt 18V Brushless Cordless Drill');
    assert.equal(drill.photo, 'sample-photo:drill-1');
    assert.equal(ids(raw).filter((id) => id.startsWith('seed-sample-')).length, 4);

    raw.prepare("UPDATE assets SET location = 'Shed' WHERE id = 'seed-sample-drill'").run();
    await upgradeSampleItems(db, TODAY);
    const kept = raw.prepare("SELECT location FROM assets WHERE id = 'seed-sample-drill'").get() as { location: string };
    assert.equal(kept.location, 'Shed');
  });

  it('removes the samples and leaves a real item', async () => {
    const { db, raw } = await freshDb();
    insertRealItem(raw);
    await loadSampleItems(db, 'AUD', TODAY);
    await clearLoadedSamples(db);
    assert.deepEqual(ids(raw), ['real-1']);
    const photos = raw.prepare("SELECT COUNT(*) AS n FROM asset_photos WHERE asset_id LIKE 'seed-sample-%'").get() as { n: number };
    assert.equal(photos.n, 0);
  });

  it('does not load samples on its own when the vault has none', async () => {
    const { db, raw } = await freshDb();
    await upgradeSampleItems(db, TODAY);
    assert.deepEqual(ids(raw), []);
  });
});

const flag = (raw: Raw) =>
  (raw.prepare("SELECT value FROM app_meta WHERE key = 'pref.samples_dismissed'").get() as { value: string } | undefined)?.value;

describe('dismissed samples stay gone', () => {
  it('removes every sample, remembers the choice, and refuses to load them again', async () => {
    const { db, raw } = await freshDb();
    insertRealItem(raw);
    await loadSampleItems(db, 'AUD', TODAY);
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at)
         VALUES ('demo-tech-1', 'Demo', 'Brand', 'M', 'tech', 100, '2026-01-01', '2028-01-01', '', 'Desk', 1, 1),
                ('seed-rolex-submariner', 'Rolex', 'Rolex', 'M', 'watches', 100, '2026-01-01', '2028-01-01', '', 'Safe', 1, 1)`
      )
      .run();
    await dismissSamples(db);

    assert.deepEqual(ids(raw), ['real-1']);
    assert.equal(flag(raw), '1');
    const photos = raw.prepare("SELECT COUNT(*) AS n FROM asset_photos WHERE asset_id LIKE 'seed-%' OR asset_id LIKE 'demo-%'").get() as { n: number };
    assert.equal(photos.n, 0);

    assert.equal(await loadSampleItems(db, 'AUD', TODAY), 0);
    assert.deepEqual(ids(raw), ['real-1']);
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at)
         VALUES ('seed-sample-tv', 'LG C4', '', 'TV-55', 'electronics', 119900, '2026-01-01', '2028-01-01', 'sample-photo:tv-1', 'Living room', 1, 1)`
      )
      .run();
    await enforceSampleDismissal(db);
    await upgradeSampleItems(db, TODAY);
    assert.deepEqual(ids(raw), ['real-1']);
    assert.equal(flag(raw), '1');
  });

  it('strips samples that are still mixed in with a real item, and hides them from the list', async () => {
    const { db, raw } = await freshDb();
    insertRealItem(raw);
    await loadSampleItems(db, 'AUD', TODAY);
    await enforceSampleDismissal(db);
    assert.deepEqual(ids(raw), ['real-1']);
    assert.equal(flag(raw), '1');
    assert.equal(await upgradeSampleItems(db, TODAY), undefined);
    assert.deepEqual(ids(raw), ['real-1']);
  });

  it('loads again only when the owner asks and the vault is empty', async () => {
    const { db, raw } = await freshDb();
    await loadSampleItems(db, 'AUD', TODAY);
    await dismissSamples(db);
    assert.equal(await loadSampleItems(db, 'AUD', TODAY, { userAsked: true }), 4);
    assert.equal(flag(raw), '0');
    assert.equal(ids(raw).filter((id) => id.startsWith('seed-sample-')).length, 4);

    insertRealItem(raw);
    assert.equal(await loadSampleItems(db, 'AUD', TODAY, { userAsked: true }), 0);
    await enforceSampleDismissal(db);
    assert.deepEqual(ids(raw), ['real-1']);
    assert.equal(flag(raw), '1');
  });
});
