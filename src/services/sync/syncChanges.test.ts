import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/sqliteTestDb';

import {
  applyPulledChanges,
  collectLocalChanges,
  emptyChanges,
  fromRemoteChanges,
  readCursor,
  readPushCursor,
  toRemoteChanges,
  writeCursor,
  writePushCursor,
} from './syncChanges';

const asset = (id: string, updatedAt: number, name = 'Laptop') => ({
  id,
  name,
  brand: 'Apple',
  model_number: 'A1',
  category: 'tech',
  purchase_price_cents: 179900,
  purchase_date: '2026-01-01',
  warranty_end_date: '2028-01-01',
  photo_uri: 'file://remote-device/photo.jpg',
  location: 'Office',
  created_at: 1000,
  updated_at: updatedAt,
});

describe('workspace sync, on the device', () => {
  it('collects only this workspace\'s changes since the cursor, without device file paths', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    const insert = raw.prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
        warranty_end_date, photo_uri, location, created_at, updated_at, workspace_id)
       VALUES (?, 'Laptop', 'Apple', 'A1', 'tech', 179900, '2026-01-01', '2028-01-01', 'file://p.jpg', 'Office', 5000, 5000, ?)`
    );
    insert.run('mine', 'w1');
    insert.run('theirs', 'w2');
    insert.run('unassigned', null);

    const changes = await collectLocalChanges(db, 'w1', 0);
    assert.deepEqual(
      [...changes.assets.created, ...changes.assets.updated].map((row) => row.id),
      ['mine']
    );
    assert.ok(!('photo_uri' in (changes.assets.created[0] ?? {})), 'device paths are not sent');
    assert.equal(changes.assets.created[0]?.second_name, '', 'a second name is sent with the item');
    assert.equal((await collectLocalChanges(db, 'w1', 6000)).assets.created.length, 0, 'nothing newer than the cursor');
  });

  it('applies pulled rows newer-wins, keeps local file paths, and deletes by id', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at, workspace_id)
         VALUES ('a1', 'Local name', 'Apple', 'A1', 'tech', 179900, '2026-01-01', '2028-01-01', 'file://local.jpg', 'Office', 1000, 2000, 'w1')`
      )
      .run();

    const changes = emptyChanges();
    changes.assets.updated.push({ ...asset('a1', 3000, 'Remote name'), second_name: 'The other name' }, asset('a1b', 100, 'Stale'));
    changes.assets.created.push(asset('a2', 3000, 'New from partner'));
    await applyPulledChanges(db, 'w1', changes);

    const get = (id: string) =>
      raw.prepare('SELECT name, photo_uri, workspace_id, second_name FROM assets WHERE id = ?').get(id) as
        | { name: string; photo_uri: string; workspace_id: string; second_name: string }
        | undefined;
    assert.equal(get('a1')?.name, 'Remote name', 'newer remote row wins');
    assert.equal(get('a1')?.second_name, 'The other name', 'the second name arrives with the row');
    assert.equal(get('a1')?.photo_uri, 'file://local.jpg', 'the local photo path is kept');
    assert.equal(get('a2')?.workspace_id, 'w1');
    assert.equal(get('a2')?.photo_uri, '', 'a new row has no local file yet');

    const older = emptyChanges();
    older.assets.updated.push(asset('a1', 2500, 'Older remote'));
    await applyPulledChanges(db, 'w1', older);
    assert.equal(get('a1')?.name, 'Remote name', 'an older remote row does not overwrite');

    const deletion = emptyChanges();
    deletion.assets.deleted.push('a2');
    await applyPulledChanges(db, 'w1', deletion);
    assert.equal(get('a2'), undefined);
  });

  it('sends and applies the main-item link, and clears it when the main item is deleted remotely', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    const insert = raw.prepare(
      `INSERT INTO assets (id, name, brand, model_number, category, parent_asset_id, purchase_price_cents,
        purchase_date, warranty_end_date, photo_uri, location, created_at, updated_at, workspace_id)
       VALUES (?, ?, 'Samsung', 'A1', ?, ?, 1000, '2026-01-01', '2028-01-01', '', 'Home', 1000, 5000, 'w1')`
    );
    insert.run('phone', 'Galaxy S25 Ultra', 'electronics', null);
    insert.run('case', 'Clear case', 'accessories', 'phone');

    const local = await collectLocalChanges(db, 'w1', 0);
    const sent = local.assets.created.find((row) => row.id === 'case');
    assert.equal(sent?.parent_asset_id, 'phone', 'the link is serialized for push');

    const pulled = emptyChanges();
    pulled.assets.created.push(asset('parent-2', 4000, 'Parent'), {
      ...asset('child-2', 5000, 'Child'),
      category: 'accessories',
      parent_asset_id: 'parent-2',
    });
    await applyPulledChanges(db, 'w1', pulled);
    const linkOf = (id: string) =>
      raw.prepare('SELECT parent_asset_id FROM assets WHERE id = ?').get(id) as { parent_asset_id: string | null } | undefined;
    assert.equal(linkOf('child-2')?.parent_asset_id, 'parent-2', 'a pulled link is stored');

    const unlink = emptyChanges();
    unlink.assets.updated.push({ ...asset('child-2', 6000, 'Child'), parent_asset_id: null });
    await applyPulledChanges(db, 'w1', unlink);
    assert.equal(linkOf('child-2')?.parent_asset_id, null, 'a pulled unlink clears the link');

    const relink = emptyChanges();
    relink.assets.updated.push({ ...asset('child-2', 7000, 'Child'), parent_asset_id: 'parent-2' });
    await applyPulledChanges(db, 'w1', relink);
    assert.equal(linkOf('child-2')?.parent_asset_id, 'parent-2');

    const deletion = emptyChanges();
    deletion.assets.deleted.push('parent-2');
    await applyPulledChanges(db, 'w1', deletion);
    assert.equal(linkOf('parent-2'), undefined);
    assert.equal(linkOf('child-2')?.parent_asset_id, null, 'deleting the main item clears the child link');
  });

  it('does not write a pulled sample item back onto the phone', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    const changes = emptyChanges();
    changes.assets.created.push(asset('seed-sample-tv', 3000, 'LG C4'));
    changes.documents.created.push({
      id: 'doc-sample',
      asset_id: 'seed-sample-tv',
      kind: 'receipt',
      title: 'Receipt',
      file_uri: 'file://r',
      created_at: 3000,
      updated_at: 3000,
    });
    await applyPulledChanges(db, 'w1', changes);
    const sample = raw.prepare("SELECT id FROM assets WHERE id = 'seed-sample-tv'").get();
    const document = raw.prepare("SELECT id FROM documents WHERE id = 'doc-sample'").get();
    assert.equal(sample, undefined);
    assert.equal(document, undefined);
  });

  it('keeps one cursor per workspace', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    assert.equal(await readCursor(db, 'w1'), 0);
    await writeCursor(db, 'w1', 1234);
    assert.equal(await readCursor(db, 'w1'), 1234);
    assert.equal(await readCursor(db, 'w2'), 0);
  });
});

describe('push cursor', () => {
  it('is kept apart from the pull cursor, and leaves demo and sample deletions out of what is sent', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    await writeCursor(db, 'w1', 999_999_999);
    assert.equal(await readPushCursor(db, 'w1'), 0, 'the server clock does not move the local push cursor');
    await writePushCursor(db, 'w1', 42);
    assert.equal(await readPushCursor(db, 'w1'), 42);
    assert.equal(await readCursor(db, 'w1'), 999_999_999);

    for (const id of ['real-1', 'demo-1', 'seed-1']) {
      raw.prepare("INSERT INTO deleted_records (table_name, record_id, deleted_at) VALUES ('assets', ?, 100)").run(id);
    }
    assert.deepEqual((await collectLocalChanges(db, 'w1', 0)).assets.deleted, ['real-1']);
  });
});

describe('server table names', () => {
  it('sends maintenance_records as maintenance_logs and reads it back', () => {
    const changes = emptyChanges();
    changes.maintenance_records.created.push({ id: 'svc_1' });
    const remote = toRemoteChanges(changes);
    assert.deepEqual(Object.keys(remote).sort(), ['assets', 'documents', 'maintenance_logs']);
    assert.equal(remote.maintenance_logs.created.length, 1);
    assert.equal(fromRemoteChanges(remote).maintenance_records.created[0].id, 'svc_1');
  });

  it('treats a missing or malformed reply as no changes', () => {
    assert.deepEqual(fromRemoteChanges(null), emptyChanges());
    assert.deepEqual(fromRemoteChanges({ assets: { created: 'nope' } }), emptyChanges());
  });
});
