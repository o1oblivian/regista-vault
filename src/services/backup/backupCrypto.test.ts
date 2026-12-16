import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createBackupKey, openSnapshot, parseEnvelope, sealSnapshot, backupKeyBytes } from './backupCrypto';
import type { Snapshot } from './snapshot';

const snapshot: Snapshot = {
  format: 1,
  schemaVersion: 20,
  createdAt: 1_800_000_000_000,
  tables: {
    assets: [{ id: 'a1', name: 'Sofa', category: 'furniture', warranty_end_date: '2028-01-01', specs_json: '{"room":"lounge"}' }],
    maintenance_records: [{ id: 'm1', asset_id: 'a1', title: 'Clean' }],
    documents: [],
    asset_photos: [],
  },
};

describe('backup envelope', () => {
  it('seals the vault rows and reads them back with the same key', async () => {
    const key = backupKeyBytes(await createBackupKey());
    const envelope = await sealSnapshot(key, snapshot);
    assert.equal(envelope.format, 2);
    assert.equal(envelope.itemCount, 1);
    assert.equal(envelope.createdAt, snapshot.createdAt);
    assert.equal(envelope.ciphertext.includes('Sofa'), false);
    const opened = await openSnapshot(key, envelope);
    assert.deepEqual(opened, snapshot);
  });

  it('does not open with a different key', async () => {
    const envelope = await sealSnapshot(backupKeyBytes(await createBackupKey()), snapshot);
    const other = backupKeyBytes(await createBackupKey());
    await assert.rejects(() => openSnapshot(other, envelope));
  });

  it('rejects a file that is not an envelope', () => {
    assert.throws(() => parseEnvelope({ hello: 'world' }));
  });
});
