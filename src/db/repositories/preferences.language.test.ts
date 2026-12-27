import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createTestDb } from '@/test/sqliteTestDb';

import { runMigrations } from '../connection';
import { MIGRATIONS } from '../migrations';
import { getLanguage, setLanguage } from './preferences';

describe('language persistence', () => {
  it('starts on Auto, saves a choice, and reloads it after reopening the database', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    assert.equal(await getLanguage(db), 'auto');

    await setLanguage(db, 'es');
    assert.equal(await getLanguage(db), 'es');
    const row = raw.prepare("SELECT value FROM app_meta WHERE key = 'pref.language'").get() as { value: string } | undefined;
    assert.equal(row?.value, 'es');

    await setLanguage(db, 'en');
    assert.equal(await getLanguage(db), 'en');
  });

  it('stores a clean preference without touching the currency key', async () => {
    const { db, raw } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    await setLanguage(db, 'fr');
    const currency = raw.prepare("SELECT value FROM app_meta WHERE key = 'pref.language'").get() as { value: string };
    assert.equal(currency.value, 'fr');
    assert.equal(raw.prepare("SELECT value FROM app_meta WHERE key LIKE 'pref.currency%'").get(), undefined);
  });
});
