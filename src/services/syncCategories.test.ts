import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { ASSET_CATEGORIES } from '@/types/asset';

import {
  CATEGORIES_NEEDING_SERVER_MIGRATION,
  emptyChanges,
  isCategoryConstraintError,
  normalizeOutgoingCategories,
  withoutUnmigratedCategories,
  type SyncChanges,
} from './syncChanges';

const MIGRATIONS_DIR = join(process.cwd(), 'supabase', 'migrations');

/** The category ids the newest migration that defines the check allows. */
function serverCategories(files = readdirSync(MIGRATIONS_DIR).sort()): string[] {
  for (const file of [...files].reverse()) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    const match = /category\s+in\s*\(([^)]*)\)/i.exec(sql.replace(/--.*$/gm, ''));
    if (match?.[1]) return [...match[1].matchAll(/'([^']+)'/g)].map((id) => id[1] as string);
  }
  return [];
}

const withAssets = (rows: Record<string, unknown>[]): SyncChanges => ({
  ...emptyChanges(),
  assets: { created: rows, updated: [], deleted: [] },
});

describe('server category check', () => {
  it('allows every category the app can file an item under', () => {
    const server = new Set(serverCategories());
    const missing = ASSET_CATEGORIES.filter((id) => !server.has(id));
    assert.deepEqual(missing, [], 'Add these ids to a new supabase/migrations file that replaces assets_category_check');
  });

  it('does not allow ids the app no longer has', () => {
    const app = new Set<string>(ASSET_CATEGORIES);
    assert.deepEqual(serverCategories().filter((id) => !app.has(id)), []);
  });

  it('knows which categories an unmigrated server rejects', () => {
    for (const id of CATEGORIES_NEEDING_SERVER_MIGRATION) assert.ok((ASSET_CATEGORIES as readonly string[]).includes(id));
  });
});

describe('normalizeOutgoingCategories', () => {
  it('leaves current categories alone', () => {
    const row = { id: 'a', category: 'watches' };
    const { changes, skipped } = normalizeOutgoingCategories(withAssets([row]));
    assert.equal(changes.assets.created[0], row);
    assert.deepEqual(skipped, []);
  });

  it('maps older categories to today\'s ids without changing the input', () => {
    const row = { id: 'a', category: 'office' };
    const { changes } = normalizeOutgoingCategories(withAssets([row]));
    assert.equal(changes.assets.created[0]?.category, 'tech');
    assert.equal(row.category, 'office');
  });

  it('sends Electronics and Accessories as themselves', () => {
    const { changes, skipped } = normalizeOutgoingCategories(withAssets([{ id: 'a', category: 'electronics' }, { id: 'b', category: 'accessories' }]));
    assert.deepEqual(changes.assets.created.map((row) => row.category), ['electronics', 'accessories']);
    assert.deepEqual(skipped, []);
  });

  it('tidies case and spacing', () => {
    const { changes } = normalizeOutgoingCategories(withAssets([{ id: 'a', category: ' Cameras ' }]));
    assert.equal(changes.assets.created[0]?.category, 'cameras');
  });

  it('leaves out an unrecognised category, reports it, and keeps the valid items', () => {
    const { changes, skipped } = normalizeOutgoingCategories(
      withAssets([
        { id: 'good', category: 'tech', name: 'Private name' },
        { id: 'odd', category: 'spaceships', name: 'Private name' },
        { id: 'none', category: null },
      ])
    );
    assert.deepEqual(changes.assets.created.map((row) => row.id), ['good']);
    assert.deepEqual(skipped, [
      { id: 'odd', category: 'spaceships' },
      { id: 'none', category: 'object' },
    ]);
    assert.ok(!JSON.stringify(skipped).includes('Private name'));
  });
});

describe('category refusals from an unmigrated server', () => {
  it('recognises the constraint error', () => {
    assert.equal(isCategoryConstraintError({ message: 'new row for relation "assets" violates check constraint "assets_category_check"' }), true);
    assert.equal(isCategoryConstraintError(new Error('network request failed')), false);
    assert.equal(isCategoryConstraintError(null), false);
  });

  it('holds back only items in categories the old server lacks', () => {
    const changes = withAssets([
      { id: 'a', category: 'tech' },
      { id: 'b', category: 'wine' },
      { id: 'c', category: 'fragrance' },
    ]);
    changes.assets.updated = [{ id: 'd', category: 'apparel' }, { id: 'e', category: 'bags' }];
    const { changes: accepted, held } = withoutUnmigratedCategories(changes);
    assert.equal(held, 3);
    assert.deepEqual(accepted.assets.created.map((row) => row.id), ['a']);
    assert.deepEqual(accepted.assets.updated.map((row) => row.id), ['e']);
  });

  it('reports nothing held when no item needs the migration', () => {
    assert.equal(withoutUnmigratedCategories(withAssets([{ id: 'a', category: 'tech' }])).held, 0);
  });
});
