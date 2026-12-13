import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { restoreSampleOriginals } from './sampleCurrency';

const NOW = 1_800_000_000_000;

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const insert = raw.prepare(
    `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, currency, purchase_date,
      warranty_end_date, photo_uri, location, created_at, updated_at)
     VALUES (?, 'Item', 'Brand', 'M1', 'watches', ?, ?, '2026-01-01', '2028-01-01', '', 'Safe', ?, ?)`
  );
  insert.run('seed-rolex-submariner', 1_000, 'USD', NOW, NOW);
  insert.run('demo-tech-1', 2_000, 'EUR', NOW, NOW);
  insert.run('mine-1', 3_000, 'EUR', NOW, NOW);
  return { db, raw };
}

const read = (raw: ReturnType<typeof createTestDb>['raw'], id: string) =>
  raw.prepare('SELECT purchase_price_cents AS cents, currency FROM assets WHERE id = ?').get(id);

describe('restoreSampleOriginals', () => {
  it('puts sample items back to what they were bought for and leaves the owner’s items alone', async () => {
    const { db, raw } = await setup();

    await restoreSampleOriginals(db);

    assert.deepEqual({ ...read(raw, 'seed-rolex-submariner') }, { cents: 1_450_000, currency: 'AUD' });
    assert.deepEqual({ ...read(raw, 'demo-tech-1') }, { cents: 699_900, currency: 'AUD' });
    assert.deepEqual({ ...read(raw, 'mine-1') }, { cents: 3_000, currency: 'EUR' });
  });

  it('runs once: a later change to a sample item is not undone', async () => {
    const { db, raw } = await setup();
    await restoreSampleOriginals(db);

    raw.prepare("UPDATE assets SET currency = 'NZD' WHERE id = 'demo-tech-1'").run();
    await restoreSampleOriginals(db);

    assert.equal((read(raw, 'demo-tech-1') as { currency: string }).currency, 'NZD');
  });
});
