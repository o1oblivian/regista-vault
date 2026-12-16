import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { REGISTRY_TYPES } from '@/features/registry/registry';

import { runMigrations } from './connection';
import { MIGRATIONS } from './migrations';

const NOW = 1_700_000_000_000;

function insertAsset(raw: ReturnType<typeof createTestDb>['raw'], id = 'a1') {
  // Before v11 the category list was the original one; afterwards 'electronics' became 'tech'.
  const { user_version: version } = raw.prepare('PRAGMA user_version').get() as { user_version: number };
  const category = version >= 11 ? 'tech' : 'electronics';
  raw
    .prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at)
       VALUES (?, 'Laptop', 'Apple', 'A1', ?, 179900, '2026-01-01', '2028-01-01', '', 'Office', ?, ?)`
    )
    .run(id, category, NOW, NOW);
}

describe('migrations on real SQLite', () => {
  it('build the full schema from an empty database and land on the latest version', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);

    const version = raw.prepare('PRAGMA user_version').get() as { user_version: number };
    assert.equal(version.user_version, MIGRATIONS.length);

    const tables = (raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
      (row) => row.name
    );
    for (const expected of ['assets', 'maintenance_records', 'documents', 'app_meta', 'subscriptions', 'dossiers', 'deleted_records']) {
      assert.ok(tables.includes(expected), `missing table ${expected}`);
    }

    for (const category of ['fragrance', 'apparel', 'collectibles', 'wine', 'cars', 'garden', 'safety', 'grounds']) {
      raw
        .prepare(
          `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
            warranty_end_date, photo_uri, location, created_at, updated_at)
           VALUES (?, 'Item', 'House', '1', ?, 10000, '2026-01-01', '2027-01-01', '', 'Home', ?, ?)`
        )
        .run(category, category, NOW, NOW);
    }
    assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM assets WHERE category = 'fragrance'").get() as { n: number }).n, 1);
  });

  it('are idempotent: running again changes nothing', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    await runMigrations(db, MIGRATIONS);
    const version = raw.prepare('PRAGMA user_version').get() as { user_version: number };
    assert.equal(version.user_version, MIGRATIONS.length);
  });

  it('upgrade a database that already holds data from an older version without losing it', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 5));
    insertAsset(raw);
    raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Service', '2026-06-01', ?)`)
      .run(NOW);
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'receipt', 'R', 'file://r', ?)`)
      .run(NOW + 5);

    await runMigrations(db, MIGRATIONS);

    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM assets').get() as { n: number }).n, 1);
    const maintenance = raw.prepare("SELECT updated_at FROM maintenance_records WHERE id = 'm1'").get() as { updated_at: number };
    const document = raw.prepare("SELECT updated_at FROM documents WHERE id = 'd1'").get() as { updated_at: number };
    assert.equal(maintenance.updated_at, NOW, 'backfilled from created_at');
    assert.equal(document.updated_at, NOW + 5, 'backfilled from created_at');
  });
});

describe('sync bookkeeping (v6)', () => {
  async function fresh() {
    const test = createTestDb();
    await runMigrations(test.db, MIGRATIONS);
    return test.raw;
  }

  it('stamps updated_at on rows inserted by code that does not know the column', async () => {
    const raw = await fresh();
    insertAsset(raw);
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'receipt', 'R', 'file://r', ?)`)
      .run(NOW);
    const row = raw.prepare("SELECT updated_at FROM documents WHERE id = 'd1'").get() as { updated_at: number };
    assert.ok(row.updated_at > NOW, 'stamped with the current time');
  });

  it('refreshes updated_at when a row changes without the writer touching it', async () => {
    const raw = await fresh();
    insertAsset(raw);
    raw.prepare("UPDATE assets SET name = 'Renamed' WHERE id = 'a1'").run();
    const row = raw.prepare("SELECT updated_at FROM assets WHERE id = 'a1'").get() as { updated_at: number };
    assert.ok(row.updated_at > NOW);
  });

  it('keeps an explicit updated_at when the writer sets one', async () => {
    const raw = await fresh();
    insertAsset(raw);
    raw.prepare("UPDATE assets SET name = 'Renamed', updated_at = 42 WHERE id = 'a1'").run();
    const row = raw.prepare("SELECT updated_at FROM assets WHERE id = 'a1'").get() as { updated_at: number };
    assert.equal(row.updated_at, 42);
  });

  it('records a tombstone for a deleted asset and for rows removed by cascade', async () => {
    const raw = await fresh();
    insertAsset(raw);
    raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Service', '2026-06-01', ?)`)
      .run(NOW);
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'receipt', 'R', 'file://r', ?)`)
      .run(NOW);

    raw.prepare("DELETE FROM assets WHERE id = 'a1'").run();

    const tombstones = raw
      .prepare('SELECT table_name, record_id FROM deleted_records ORDER BY table_name')
      .all() as { table_name: string; record_id: string }[];
    assert.deepEqual(
      tombstones.map((row) => `${row.table_name}:${row.record_id}`),
      ['assets:a1', 'documents:d1', 'maintenance_records:m1']
    );
  });
});

describe('store, bin and furniture (v7)', () => {
  it('keeps every row, child row and trigger when the assets table is rebuilt', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 6));
    insertAsset(raw);
    raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'a1', 'Service', '2026-06-01', ?)`)
      .run(NOW);
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'receipt', 'R', 'file://r', ?)`)
      .run(NOW);

    await runMigrations(db, MIGRATIONS);

    const asset = raw.prepare("SELECT name, store, deleted_at FROM assets WHERE id = 'a1'").get() as {
      name: string;
      store: string | null;
      deleted_at: number | null;
    };
    assert.deepEqual({ ...asset }, { name: 'Laptop', store: null, deleted_at: null });
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM maintenance_records').get() as { n: number }).n, 1);
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 1);
    assert.equal((raw.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys, 1);

    raw.prepare("DELETE FROM assets WHERE id = 'a1'").run();
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 0, 'cascade still works');
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM deleted_records').get() as { n: number }).n, 3);
  });

  it('accepts furniture and still rejects an unknown category', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    const insert = (id: string, category: string) =>
      raw
        .prepare(
          `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
            warranty_end_date, photo_uri, location, created_at, updated_at)
           VALUES (?, 'Sofa', 'Koala', 'K1', ?, 100000, '2026-01-01', '2028-01-01', '', 'Lounge', ?, ?)`
        )
        .run(id, category, NOW, NOW);

    insert('s1', 'furniture');
    assert.throws(() => insert('s2', 'spaceship'), /CHECK/);
  });

  it('refuses a migration that leaves broken references, rolling it back', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 6));
    insertAsset(raw);
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'a1', 'receipt', 'R', 'file://r', ?)`)
      .run(NOW);

    await assert.rejects(
      () => runMigrations(db, [...MIGRATIONS.slice(0, 6), 'DELETE FROM assets;']),
      /broken references/
    );
    const version = raw.prepare('PRAGMA user_version').get() as { user_version: number };
    assert.equal(version.user_version, 6);
    assert.equal((raw.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number }).foreign_keys, 1);
  });

  it('v11 and v12 map the original categories onto the sixteen current ones, keeps the data, and adds a GST column', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 10));
    const insert = (id: string, category: string, itemType: string | null = null) =>
      raw
        .prepare(`INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at, item_type)
         VALUES (?, 'Thing', 'Brand', 'M1', ?, 100000, '2026-01-01', '2028-01-01', '', 'Home', ?, ?, ?)`)
        .run(id, category, NOW, NOW, itemType);
    insert('e1', 'electronics');
    insert('e2', 'electronics', 'tv');
    insert('t1', 'tools');
    insert('b1', 'bags');
    insert('w1', 'watches');
    insert('f1', 'furniture');
    raw.prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'e1', 'receipt', 'R', 'file://r', ?)`).run(NOW);

    await runMigrations(db, MIGRATIONS);

    const categoryOf = (id: string) => (raw.prepare('SELECT category FROM assets WHERE id = ?').get(id) as { category: string }).category;
    assert.equal(categoryOf('e1'), 'tech');
    assert.equal(categoryOf('t1'), 'machinery');
    assert.equal(categoryOf('b1'), 'bags');
    assert.equal(categoryOf('w1'), 'watches');
    assert.equal(categoryOf('f1'), 'furniture');
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 1, 'children survive the rebuild');

    const update = (sql: string) => raw.prepare(sql).run();
    update("UPDATE assets SET gst_cents = 1500 WHERE id = 'e1'");
    assert.throws(() => update("UPDATE assets SET gst_cents = -1 WHERE id = 'e1'"), /CHECK/);
    assert.throws(() => update("UPDATE assets SET category = 'audiovisual' WHERE id = 'e1'"), /CHECK/);
  });

  it('v28 adds Electronics and Accessories, and keeps every row, document, index and trigger', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 27));
    const insert = (id: string, category: string) =>
      raw
        .prepare(`INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at)
         VALUES (?, 'Thing', 'Brand', 'M1', ?, 100000, '2026-01-01', '2028-01-01', '', 'Home', ?, ?)`)
        .run(id, category, NOW, NOW);
    insert('t1', 'tech');
    insert('w1', 'watches');
    raw.prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 't1', 'receipt', 'R', 'file://r', ?)`).run(NOW);
    assert.throws(() => insert('x1', 'electronics'), /CHECK/, 'not accepted before v28');

    await runMigrations(db, MIGRATIONS);

    const categoryOf = (id: string) => (raw.prepare('SELECT category FROM assets WHERE id = ?').get(id) as { category: string }).category;
    assert.equal(categoryOf('t1'), 'tech', 'existing items keep their category');
    assert.equal(categoryOf('w1'), 'watches');
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 1);

    insert('e1', 'electronics');
    insert('a1', 'accessories');
    assert.equal(categoryOf('e1'), 'electronics');
    assert.equal(categoryOf('a1'), 'accessories');
    assert.throws(() => insert('x2', 'spaceships'), /CHECK/);

    const names = (type: string) =>
      (raw.prepare('SELECT name FROM sqlite_master WHERE type = ?').all(type) as { name: string }[]).map((row) => row.name);
    for (const trigger of ['trg_assets_touch', 'trg_assets_tombstone', 'trg_assets_workspace', 'trg_assets_owner', 'trg_documents_workspace', 'trg_maintenance_owner']) {
      assert.ok(names('trigger').includes(trigger), `${trigger} survives the rebuild`);
    }
    for (const index of ['idx_assets_category', 'idx_assets_deleted', 'idx_assets_workspace', 'idx_assets_filed_as']) {
      assert.ok(names('index').includes(index), `${index} survives the rebuild`);
    }
    assert.equal((raw.prepare('PRAGMA foreign_key_check').all() as unknown[]).length, 0);
  });

  it('v29 adds the claimable mark and tax region without touching existing items', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 28));
    raw
      .prepare(`INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at, gst_cents, price_tax, filed_as, work_use_pct)
       VALUES ('w1', 'Drill', 'Makita', 'M1', 'tech', 100000, '2026-01-01', '2028-01-01', '', 'Home', ?, ?, 9091, 'included', 'work', 60)`)
      .run(NOW, NOW);

    await runMigrations(db, MIGRATIONS);

    const row = raw.prepare('SELECT tax_claimable, tax_region, gst_cents, price_tax, filed_as, work_use_pct FROM assets WHERE id = ?').get('w1') as Record<
      string,
      unknown
    >;
    assert.deepEqual({ ...row }, { tax_claimable: 0, tax_region: null, gst_cents: 9091, price_tax: 'included', filed_as: 'work', work_use_pct: 60 });

    raw.prepare("UPDATE assets SET tax_claimable = 1, tax_region = 'GBP' WHERE id = 'w1'").run();
    assert.equal((raw.prepare('SELECT tax_claimable FROM assets WHERE id = ?').get('w1') as { tax_claimable: number }).tax_claimable, 1);
    assert.throws(() => raw.prepare("UPDATE assets SET tax_claimable = 2 WHERE id = 'w1'").run(), /CHECK/);
    assert.throws(() => raw.prepare("UPDATE assets SET tax_claimable = NULL WHERE id = 'w1'").run(), /NOT NULL/);
  });

  it('v30 keeps an extra photo and tombstones it when it is deleted', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 29));
    insertAsset(raw, 'a1');
    raw
      .prepare(`INSERT INTO asset_photos (id, asset_id, uri, position, created_at) VALUES ('p1', 'a1', 'file://photo', 0, ?)`)
      .run(NOW);

    await runMigrations(db, MIGRATIONS);

    const stamped = raw.prepare('SELECT updated_at FROM asset_photos WHERE id = ?').get('p1') as { updated_at: number };
    assert.equal(stamped.updated_at, NOW);
    raw.prepare("UPDATE asset_photos SET position = 1 WHERE id = 'p1'").run();
    assert.ok((raw.prepare('SELECT updated_at FROM asset_photos WHERE id = ?').get('p1') as { updated_at: number }).updated_at > NOW);

    raw.prepare("DELETE FROM asset_photos WHERE id = 'p1'").run();
    const tombstone = raw.prepare("SELECT table_name FROM deleted_records WHERE record_id = 'p1'").get() as { table_name: string };
    assert.equal(tombstone.table_name, 'asset_photos');
  });

  it('v12 sorts the nine v11 categories into sixteen, using the item type where one is set', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 11));
    const insert = (id: string, category: string, itemType: string | null = null) =>
      raw
        .prepare(`INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at, item_type)
         VALUES (?, 'Thing', 'Brand', 'M1', ?, 100000, '2026-01-01', '2028-01-01', '', 'Home', ?, ?, ?)`)
        .run(id, category, NOW, NOW, itemType);
    insert('av-tv', 'audiovisual', 'tv');
    insert('av-console', 'audiovisual', 'console');
    insert('av-camera', 'audiovisual', 'camera');
    insert('av-speaker', 'audiovisual', 'audio');
    insert('av-untyped', 'audiovisual');
    insert('lux-ring', 'luxury', 'jewellery');
    insert('lux-bag', 'luxury', 'handbag');
    insert('lux-untyped', 'luxury');
    insert('office', 'office', 'printer');
    insert('fleet-bike', 'fleet', 'bike');
    insert('fleet-van', 'fleet', 'biz-van');
    insert('watch', 'watches');
    insert('tools', 'machinery');
    raw.prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'av-tv', 'receipt', 'R', 'file://r', ?)`).run(NOW);

    await runMigrations(db, MIGRATIONS.slice(0, 12));

    const categoryOf = (id: string) => (raw.prepare('SELECT category FROM assets WHERE id = ?').get(id) as { category: string }).category;
    assert.deepEqual(
      ['av-tv', 'av-console', 'av-camera', 'av-speaker', 'av-untyped', 'lux-ring', 'lux-bag', 'lux-untyped', 'office', 'fleet-bike', 'fleet-van', 'watch', 'tools'].map(categoryOf),
      ['tech', 'gaming', 'cameras', 'audio', 'audio', 'jewellery', 'bags', 'bags', 'tech', 'mobility', 'machinery', 'watches', 'machinery']
    );
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 1, 'children survive the rebuild');
    assert.throws(() => raw.prepare("UPDATE assets SET category = 'luxury' WHERE id = 'watch'").run(), /CHECK/);
    raw.prepare("UPDATE assets SET category = 'footwear' WHERE id = 'watch'").run();
    assert.equal(categoryOf('watch'), 'footwear');
    const triggers = raw.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'assets'").get() as { n: number };
    assert.ok(triggers.n >= 2, 'triggers are recreated');
  });

  it('v13 moves every business-registered item into the business deck, matching the registry, and keeps the rest', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 12));
    const insert = (id: string, category: string, itemType: string | null) =>
      raw
        .prepare(`INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at, item_type)
         VALUES (?, 'Thing', 'Brand', 'M1', ?, 100000, '2026-01-01', '2028-01-01', '', 'Work', ?, ?, ?)`)
        .run(id, category, NOW, NOW, itemType);
    const businessTypes = REGISTRY_TYPES.filter((type) => type.id.startsWith('biz-'));
    // Types added after v13 stay on the category they already had. v13 only rewrites the types it names.
    const mappedByV13 = new Set([
      'biz-laptop', 'biz-workstation', 'biz-server', 'biz-network', 'biz-phone', 'biz-monitor', 'biz-ups',
      'biz-pos', 'biz-scanner', 'biz-cash-drawer', 'biz-label-printer',
      'biz-printer', 'biz-desk', 'biz-chair', 'biz-av',
      'biz-safe', 'biz-extinguisher', 'biz-alarm', 'biz-fire-panel', 'biz-access',
      'biz-coolroom', 'biz-freezer', 'biz-oven', 'biz-espresso', 'biz-dishwasher', 'biz-ice', 'biz-fryer',
      'biz-generator', 'biz-compressor', 'biz-cnc', 'biz-welder', 'biz-pump',
      'biz-power-tool', 'biz-ladder',
      'biz-test-gear', 'biz-lab',
      'biz-van', 'biz-trailer', 'biz-ev-charger',
      'biz-forklift', 'biz-pallet-jack', 'biz-racking',
      'biz-hvac', 'biz-hot-water', 'biz-solar', 'biz-lift', 'biz-scrubber',
      'biz-aed', 'biz-clinical', 'biz-dental', 'biz-autoclave',
      'biz-camera', 'biz-audio-gear', 'biz-lighting',
      'biz-radio', 'biz-phone-system',
    ]);
    for (const type of businessTypes) insert(`row-${type.id}`, 'machinery', type.id);
    insert('home-fridge', 'appliances', 'fridge');
    insert('no-type', 'watches', null);
    raw.prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'row-biz-laptop', 'receipt', 'R', 'file://r', ?)`).run(NOW);

    await runMigrations(db, MIGRATIONS);

    const categoryOf = (id: string) => (raw.prepare('SELECT category FROM assets WHERE id = ?').get(id) as { category: string }).category;
    for (const type of businessTypes.filter((type) => mappedByV13.has(type.id))) {
      assert.equal(categoryOf(`row-${type.id}`), type.category, `${type.id} lands where the registry files it`);
    }
    assert.equal(categoryOf('row-biz-grounds'), 'machinery', 'a type added after v13 keeps the category it was filed under');
    assert.equal(categoryOf('home-fridge'), 'appliances');
    assert.equal(categoryOf('no-type'), 'watches');
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM documents').get() as { n: number }).n, 1, 'children survive the rebuild');
    raw.prepare("UPDATE assets SET category = 'telecom' WHERE id = 'no-type'").run();
    assert.throws(() => raw.prepare("UPDATE assets SET category = 'fleet' WHERE id = 'no-type'").run(), /CHECK/);
  });

  it('v10 adds the owner-chosen record class (unset by default) and a work-use percentage that defaults to 100', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 9));
    insertAsset(raw, 'old');

    await runMigrations(db, MIGRATIONS);

    const existing = raw.prepare("SELECT tax_class, work_use_pct FROM assets WHERE id = 'old'").get() as {
      tax_class: string | null;
      work_use_pct: number;
    };
    assert.equal(existing.tax_class, null);
    assert.equal(existing.work_use_pct, 100);

    const update = (sql: string) => raw.prepare(sql).run();
    update("UPDATE assets SET tax_class = 'work', work_use_pct = 70 WHERE id = 'old'");
    assert.throws(() => update("UPDATE assets SET tax_class = 'deductible' WHERE id = 'old'"), /CHECK/);
    assert.throws(() => update("UPDATE assets SET work_use_pct = 0 WHERE id = 'old'"), /CHECK/);
    assert.throws(() => update("UPDATE assets SET work_use_pct = 101 WHERE id = 'old'"), /CHECK/);
  });

  it('v17 copies each record class to filed_as and also allows school', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 16));
    insertAsset(raw, 'old');
    raw.prepare("UPDATE assets SET tax_class = 'work' WHERE id = 'old'").run();

    await runMigrations(db, MIGRATIONS);

    const filed = () => (raw.prepare("SELECT filed_as FROM assets WHERE id = 'old'").get() as { filed_as: string | null }).filed_as;
    assert.equal(filed(), 'work');
    raw.prepare("UPDATE assets SET filed_as = 'school' WHERE id = 'old'").run();
    assert.equal(filed(), 'school');
    assert.throws(() => raw.prepare("UPDATE assets SET filed_as = 'deductible' WHERE id = 'old'").run(), /CHECK/);
  });
  it('v14 adds workspaces and a nullable workspace_id on assets, documents and service records without touching data', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS.slice(0, 13));
    insertAsset(raw, 'old');
    raw.prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES ('d1', 'old', 'receipt', 'R', 'file://r', ?)`).run(NOW);
    raw.prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES ('m1', 'old', 'Service', '2026-06-01', ?)`).run(NOW);

    await runMigrations(db, MIGRATIONS);

    assert.equal((raw.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, MIGRATIONS.length);
    for (const table of ['assets', 'documents', 'maintenance_records']) {
      const row = raw.prepare(`SELECT workspace_id FROM ${table} LIMIT 1`).get() as { workspace_id: string | null };
      assert.equal(row.workspace_id, null, `${table} rows keep a null workspace`);
    }
    assert.equal((raw.prepare('SELECT COUNT(*) AS n FROM assets').get() as { n: number }).n, 1);

    raw.prepare("INSERT INTO workspaces (id, name, type, plan_tier, max_seats, owner_user_id, created_at, updated_at) VALUES ('w1', 'Home', 'residential', 'duo', 2, NULL, ?, ?)").run(NOW, NOW);
    raw.prepare("INSERT INTO workspace_members (id, workspace_id, user_id, role, device_name, joined_at) VALUES ('wm1', 'w1', 'u1', 'owner', 'Phone', ?)").run(NOW);
    raw.prepare("UPDATE assets SET workspace_id = 'w1' WHERE id = 'old'").run();
    assert.throws(() => raw.prepare("INSERT INTO workspaces (id, name, type, plan_tier, max_seats, created_at, updated_at) VALUES ('w2', 'X', 'family', 'solo', 1, 1, 1)").run(), /CHECK/);
    assert.throws(() => raw.prepare("INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at) VALUES ('wm2', 'w1', 'u2', 'admin', 1)").run(), /CHECK/);
    assert.throws(() => raw.prepare("INSERT INTO workspace_members (id, workspace_id, user_id, role, joined_at) VALUES ('wm3', 'w1', 'u1', 'partner', 1)").run(), /UNIQUE/);
  });});
