import type { SQLiteDatabase } from 'expo-sqlite';

import { dbAll, dbFirst, dbRun, dbTransaction } from './query';

/** The signed-in account. Absent when nobody is signed in, so lists then show only unowned rows. */
export const ACTIVE_USER_KEY = 'account.active_user';

/**
 * The account that owns rows saved before accounts were separated, and rows added on this phone while signed out.
 * A later account must not be given those rows.
 */
export const NULL_OWNER_KEY = 'account.null_owner';

const WORKSPACE_PREFIX = 'sync.workspace.';

/**
 * True when `column` belongs to the signed-in account, or to nobody when signed out.
 * `column` is a fixed SQL identifier from this file, never user input.
 */
export function ownerMatches(column: string): string {
  return `(
    (${column} IS NULL AND (SELECT value FROM app_meta WHERE key = '${ACTIVE_USER_KEY}') IS NULL)
    OR ${column} = (SELECT value FROM app_meta WHERE key = '${ACTIVE_USER_KEY}')
  )`;
}

/**
 * An item this phone should show right now: the sample collection, the signed-in account's own rows, or a row in
 * the workspace that is switched on (a household the account belongs to). Another account's rows stay hidden.
 */
export function assetVisible(alias = ''): string {
  const col = (name: string) => (alias ? `${alias}.${name}` : name);
  return `(
    ${col('id')} LIKE 'demo-%' OR ${col('id')} LIKE 'seed-%'
    OR ${ownerMatches(col('owner_id'))}
    OR (
      ${col('workspace_id')} IS NOT NULL
      AND ${col('workspace_id')} = (SELECT value FROM app_meta WHERE key = 'sync.active_workspace')
    )
  )`;
}

/** A document follows its item. One with no item follows its own owner. `d` and `a` are the query's aliases. */
export function documentVisible(): string {
  return `(
    ${ownerMatches('d.owner_id')}
    OR (a.id IS NOT NULL AND ${assetVisible('a')})
  )`;
}

let switchQueue: Promise<void> = Promise.resolve();

/**
 * Makes `userId` the account whose rows the lists show, and stamps ownership onto rows that do not have it yet.
 * Pass null on sign-out. Calls are queued so a fast account switch cannot finish out of order.
 * Sample rows (`demo-` / `seed-`) are left unowned so every account can still see the sample collection.
 */
export function activateAccount(db: SQLiteDatabase, userId: string | null): Promise<void> {
  const run = switchQueue.then(() => applyAccountSwitch(db, userId));
  switchQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function applyAccountSwitch(db: SQLiteDatabase, userId: string | null): Promise<void> {
  if (!userId) {
    await dbRun(db, 'DELETE FROM app_meta WHERE key = ?', [ACTIVE_USER_KEY]);
    return;
  }

  await dbTransaction(db, async () => {
    await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [ACTIVE_USER_KEY, userId]);

    const remembered = await dbAll<{ key: string; value: string }>(
      db,
      `SELECT key, value FROM app_meta WHERE key LIKE ?`,
      [`${WORKSPACE_PREFIX}%`]
    );
    for (const row of remembered) {
      const owner = row.key.slice(WORKSPACE_PREFIX.length);
      if (!owner || !row.value) continue;
      await dbRun(
        db,
        `UPDATE assets SET owner_id = ?
         WHERE owner_id IS NULL AND workspace_id = ?
           AND id NOT LIKE 'demo-%' AND id NOT LIKE 'seed-%'`,
        [owner, row.value]
      );
    }

    await copyChildOwners(db);

    const holder = await dbFirst<{ value: string }>(db, 'SELECT value FROM app_meta WHERE key = ?', [NULL_OWNER_KEY]);
    if (!holder || holder.value === userId) {
      await dbRun(
        db,
        `UPDATE assets SET owner_id = ?
         WHERE owner_id IS NULL AND workspace_id IS NULL
           AND id NOT LIKE 'demo-%' AND id NOT LIKE 'seed-%'`,
        [userId]
      );
      await dbRun(db, `UPDATE documents SET owner_id = ? WHERE owner_id IS NULL AND asset_id IS NULL`, [userId]);
      if (!holder) {
        await dbRun(db, 'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)', [NULL_OWNER_KEY, userId]);
      }
      await copyChildOwners(db);
    }
  });
}

async function copyChildOwners(db: SQLiteDatabase): Promise<void> {
  await dbRun(
    db,
    `UPDATE documents SET owner_id = (SELECT a.owner_id FROM assets a WHERE a.id = documents.asset_id)
     WHERE owner_id IS NULL AND asset_id IS NOT NULL
       AND (SELECT a.owner_id FROM assets a WHERE a.id = documents.asset_id) IS NOT NULL`
  );
  await dbRun(
    db,
    `UPDATE maintenance_records
     SET owner_id = (SELECT a.owner_id FROM assets a WHERE a.id = maintenance_records.asset_id)
     WHERE owner_id IS NULL
       AND (SELECT a.owner_id FROM assets a WHERE a.id = maintenance_records.asset_id) IS NOT NULL`
  );
}
