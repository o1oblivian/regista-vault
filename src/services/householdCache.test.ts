import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { createTestDb } from '@/test/sqliteTestDb';

import { cacheHousehold, readCachedHousehold, type CachedHousehold } from './householdCache';

const duo: CachedHousehold = {
  workspaceId: 'duo-ws',
  name: "Path's collection",
  maxLinked: 2,
  planType: 'residential',
  planTier: 'duo',
  members: [
    {
      userId: 'owner',
      role: 'owner',
      deviceName: 'Phone',
      displayName: 'Path',
      email: 'owner@example.com',
      joinedAt: '2026-11-20T00:00:00.000Z',
    },
    {
      userId: 'partner',
      role: 'partner',
      deviceName: 'Phone',
      displayName: 'Pat',
      email: 'partner@example.com',
      joinedAt: '2026-12-10T06:21:38.000Z',
    },
  ],
};

describe('local household roster', () => {
  it('stores the linked household and replaces members who have left', async () => {
    const { db } = createTestDb();
    await runMigrations(db, MIGRATIONS);
    await cacheHousehold(db, duo);
    const stored = await readCachedHousehold(db, 'duo-ws');
    assert.equal(stored?.name, "Path's collection");
    assert.equal(stored?.planTier, 'duo');
    assert.equal(stored?.maxLinked, 2);
    assert.deepEqual(
      stored?.members.map((member) => member.role),
      ['owner', 'partner'],
    );

    await cacheHousehold(db, { ...duo, members: duo.members.slice(0, 1) });
    const after = await readCachedHousehold(db, 'duo-ws');
    assert.deepEqual(
      after?.members.map((member) => member.userId),
      ['owner'],
    );
  });
});
