import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyChanges } from './syncChanges';
import { folderOf, mergeBackfill, planDownloads, planUploads, stampUploads, storagePathFor } from './syncMediaPlan';

const WORKSPACE = '11111111-1111-1111-1111-111111111111';

describe('shared media paths', () => {
  it('puts a stored file in that household folder, as a jpeg when it is a photo', () => {
    assert.equal(
      storagePathFor(WORKSPACE, 'file:///data/gearos/receipts/m_1.PNG'),
      `${WORKSPACE}/receipts/m_1.jpg`
    );
    assert.equal(storagePathFor(WORKSPACE, 'file:///data/gearos/documents/manual.pdf'), `${WORKSPACE}/documents/manual.pdf`);
    assert.equal(storagePathFor(WORKSPACE, 'https://example.com/a.jpg'), null);
    assert.equal(storagePathFor('', 'file:///data/gearos/photos/a.jpg'), null);
  });

  it('plans an upload only for a file this app stored', () => {
    const planned = planUploads(WORKSPACE, [
      { table: 'documents', id: 'd1', field: 'file', localUri: 'file:///data/gearos/receipts/r.png' },
      { table: 'assets', id: 'a1', field: 'photo', localUri: '' },
      { table: 'assets', id: 'a1', field: 'receipt', localUri: 'https://cdn.example/r.jpg' },
    ]);
    assert.equal(planned.length, 1);
    assert.equal(planned[0]?.storagePath, `${WORKSPACE}/receipts/r.jpg`);
  });

  it('stamps the shared path onto the outgoing row and leaves every other row alone', () => {
    const changes = emptyChanges();
    changes.documents.created.push({ id: 'd1', title: 'Receipt', updated_at: 5000 });
    changes.documents.created.push({ id: 'd2', title: 'Note' });
    const stamped = stampUploads(changes, [
      {
        table: 'documents',
        id: 'd1',
        field: 'file',
        localUri: 'file:///data/gearos/receipts/r.png',
        storagePath: `${WORKSPACE}/receipts/r.jpg`,
      },
    ]);
    assert.equal(stamped.documents.created[0]?.storage_path, `${WORKSPACE}/receipts/r.jpg`);
    assert.equal(stamped.documents.created[0]?.updated_at, 5001);
    assert.equal(stamped.documents.created[1]?.storage_path, undefined);
    assert.equal(changes.documents.created[0]?.storage_path, undefined);
  });

  it('reads the shared paths off a pulled row', () => {
    const changes = emptyChanges();
    changes.assets.created.push({ id: 'a1', photo_storage_path: `${WORKSPACE}/photos/p.jpg`, receipt_storage_path: '' });
    changes.documents.updated.push({ id: 'd1', storage_path: `${WORKSPACE}/documents/manual.pdf` });
    const downloads = planDownloads(changes);
    assert.deepEqual(
      downloads.map((file) => file.field),
      ['photo', 'file']
    );
    assert.equal(folderOf(downloads[1]?.storagePath ?? ''), 'documents');
  });

  it('adds rows the one-time pass found, without replacing a row already going out', () => {
    const current = emptyChanges();
    current.documents.updated.push({ id: 'd1', title: 'Edited' });
    const everything = emptyChanges();
    everything.documents.created.push({ id: 'd1', title: 'Old' }, { id: 'd2', title: 'Already here' });
    const merged = mergeBackfill(current, everything);
    assert.equal(merged.documents.updated.length, 2);
    assert.equal(merged.documents.updated[0]?.title, 'Edited');
    assert.equal(merged.documents.updated[1]?.id, 'd2');
    assert.equal(merged.documents.created.length, 0);
  });
});
