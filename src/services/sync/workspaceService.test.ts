import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { dbRun } from '@/db/query';
import { setAccountType } from '@/db/repositories/preferences';
import { activateSubscription, claimUnownedPlan, getActiveSubscription } from '@/db/repositories/subscriptions';
import { createTestDb } from '@/test/sqliteTestDb';

import {
  activeWorkspaceId,
  adoptWorkspace,
  assignWorkspace,
  currentPlan,
  deactivateWorkspace,
  ensureWorkspace,
  preferredWorkspaceId,
  planFromSubscription,
  shouldPublishPlan,
  shouldSyncWorkspacePlan,
  syncWorkspacePlan,
  type WorkspaceMembership,
  type WorkspacePlan,
  type WorkspaceRemote,
} from './workspaceService';

async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const asset = (id: string) =>
    raw
      .prepare(
        `INSERT INTO assets (id, name, brand, model_number, category, purchase_price_cents, purchase_date,
          warranty_end_date, photo_uri, location, created_at, updated_at)
         VALUES (?, 'Laptop', 'Apple', 'A1', 'tech', 179900, '2026-01-01', '2028-01-01', '', 'Office', 5000, 5000)`
      )
      .run(id);
  const doc = (id: string, assetId: string | null) =>
    raw
      .prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES (?, ?, 'receipt', 'R', 'file://r', 5000)`)
      .run(id, assetId);
  const service = (id: string, assetId: string) =>
    raw
      .prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, 'Service', '2027-01-01', 5000)`)
      .run(id, assetId);
  const workspaceOf = (table: string, id: string) =>
    (raw.prepare(`SELECT workspace_id AS w FROM ${table} WHERE id = ?`).get(id) as { w: string | null }).w;
  return { db, raw, asset, doc, service, workspaceOf };
}

interface FakeRemote extends WorkspaceRemote {
  calls: string[];
  created: unknown[];
}

function fakeRemote(existing: WorkspaceMembership[] = []): FakeRemote {
  const remote: FakeRemote = {
    calls: [],
    created: [],
    async memberships() {
      remote.calls.push('memberships');
      return existing;
    },
    async createWorkspace(input) {
      remote.calls.push('create');
      remote.created.push(input);
      return 'ws-new';
    },
    async updatePlan(workspaceId: string, plan: WorkspacePlan) {
      remote.calls.push(`update:${workspaceId}:${plan.planTier}:${plan.maxSeats}`);
    },
  };
  return remote;
}

describe('workspace assignment', () => {
  it('leaves new rows unassigned until a workspace is switched on', async () => {
    const t = await setup();
    t.asset('a1');
    assert.equal(t.workspaceOf('assets', 'a1'), null);
    assert.equal(await activeWorkspaceId(t.db), null);
  });

  it('assigns existing rows once, but never sample or demo items, nor children of items it skipped', async () => {
    const t = await setup();
    t.asset('a1');
    t.asset('demo-1');
    t.asset('seed-1');
    t.doc('d1', 'a1');
    t.doc('d2', 'demo-1');
    t.doc('d3', null);
    t.service('m1', 'a1');
    t.service('m2', 'seed-1');

    await assignWorkspace(t.db, 'ws-1');

    assert.equal(t.workspaceOf('assets', 'a1'), 'ws-1');
    assert.equal(t.workspaceOf('assets', 'demo-1'), null);
    assert.equal(t.workspaceOf('assets', 'seed-1'), null);
    assert.equal(t.workspaceOf('documents', 'd1'), 'ws-1');
    assert.equal(t.workspaceOf('documents', 'd2'), null, 'a document of a demo item stays on the phone');
    assert.equal(t.workspaceOf('documents', 'd3'), 'ws-1', 'a document with no item joins the workspace');
    assert.equal(t.workspaceOf('maintenance_records', 'm1'), 'ws-1');
    assert.equal(t.workspaceOf('maintenance_records', 'm2'), null);
    assert.equal(await activeWorkspaceId(t.db), 'ws-1');

    await assignWorkspace(t.db, 'ws-1'); // again: nothing changes
    assert.equal(t.workspaceOf('assets', 'demo-1'), null);
  });

  it('makes assigned rows look changed, so the next sync uploads them', async () => {
    const t = await setup();
    t.asset('a1');
    await assignWorkspace(t.db, 'ws-1');
    const row = t.raw.prepare("SELECT updated_at FROM assets WHERE id = 'a1'").get() as { updated_at: number };
    assert.ok(row.updated_at > 5000);
  });

  it('assigns rows added afterwards on its own, with the same rules', async () => {
    const t = await setup();
    await assignWorkspace(t.db, 'ws-1');
    t.asset('a2');
    t.asset('demo-2');
    t.doc('d1', 'a2');
    t.doc('d2', 'demo-2');
    t.service('m1', 'a2');
    t.service('m2', 'demo-2');
    assert.equal(t.workspaceOf('assets', 'a2'), 'ws-1');
    assert.equal(t.workspaceOf('assets', 'demo-2'), null);
    assert.equal(t.workspaceOf('documents', 'd1'), 'ws-1');
    assert.equal(t.workspaceOf('documents', 'd2'), null);
    assert.equal(t.workspaceOf('maintenance_records', 'm1'), 'ws-1');
    assert.equal(t.workspaceOf('maintenance_records', 'm2'), null);
  });

  it('stops assigning after sign-out, and keeps what was already assigned', async () => {
    const t = await setup();
    t.asset('a1');
    await assignWorkspace(t.db, 'ws-1');
    await deactivateWorkspace(t.db);
    t.asset('a2');
    assert.equal(t.workspaceOf('assets', 'a1'), 'ws-1');
    assert.equal(t.workspaceOf('assets', 'a2'), null);
    await assignWorkspace(t.db, 'ws-1'); // signing back in picks up what was added while signed out
    assert.equal(t.workspaceOf('assets', 'a2'), 'ws-1');
  });
});

describe('finding or creating the workspace', () => {
  const user = { id: 'u1', email: 'sam@example.com' };

  it('creates one on first sign-in, then keeps it when the account has not joined another household', async () => {
    const t = await setup();
    t.asset('a1');
    const remote = fakeRemote();
    assert.equal(await ensureWorkspace(t.db, remote, user), 'ws-new');
    assert.deepEqual(remote.calls, ['memberships', 'create']);
    assert.deepEqual(remote.created[0], { name: "sam's collection", ownerId: 'u1', type: 'residential', planTier: 'solo', maxSeats: 1 });
    assert.equal(t.workspaceOf('assets', 'a1'), 'ws-new');

    const again = fakeRemote();
    assert.equal(await ensureWorkspace(t.db, again, user), 'ws-new');
    assert.deepEqual(again.calls, ['memberships']);
  });

  it('switches a phone that already has its own workspace onto the household it joined', async () => {
    const t = await setup();
    t.asset('a1');
    await ensureWorkspace(t.db, fakeRemote(), user);
    assert.equal(t.workspaceOf('assets', 'a1'), 'ws-new');

    await adoptWorkspace(t.db, user.id, 'household-ws');
    t.asset('a2');
    assert.equal(await activeWorkspaceId(t.db), 'household-ws');
    assert.equal(t.workspaceOf('assets', 'a2'), 'household-ws');

    const remote = fakeRemote([{ workspaceId: 'ws-new', role: 'owner' }]);
    assert.equal(await ensureWorkspace(t.db, remote, user), 'household-ws');
    assert.deepEqual(remote.calls, ['memberships']);
  });

  it('follows the household a partner or technician joined, not the personal workspace they also own', async () => {
    const t = await setup();
    const remote = fakeRemote([
      { workspaceId: 'own-ws', role: 'owner' },
      { workspaceId: 'fleet-ws', role: 'technician' },
    ]);
    assert.equal(await ensureWorkspace(t.db, remote, user), 'fleet-ws');
    assert.ok(!remote.calls.includes('create'));

    const remembered = fakeRemote([
      { workspaceId: 'own-ws', role: 'owner' },
      { workspaceId: 'fleet-ws', role: 'technician' },
    ]);
    assert.equal(await ensureWorkspace(t.db, remembered, user), 'fleet-ws');
  });

  it('reuses the workspace the account already owns when it has not joined another', async () => {
    const t = await setup();
    const remote = fakeRemote([{ workspaceId: 'own-ws', role: 'owner' }]);
    assert.equal(await ensureWorkspace(t.db, remote, user), 'own-ws');
    assert.equal(preferredWorkspaceId(null, [{ workspaceId: 'own-ws', role: 'owner' }]), 'own-ws');
    assert.equal(
      preferredWorkspaceId('personal', [
        { workspaceId: 'personal', role: 'owner' },
        { workspaceId: 'fleet-ws', role: 'technician' },
      ]),
      'fleet-ws',
    );
  });

  it('leaves a remembered personal workspace when memberships include a linked Duo', async () => {
    const t = await setup();
    const remote = fakeRemote([
      { workspaceId: 'personal', role: 'owner', planType: 'residential', planTier: 'solo', maxLinked: 1 },
    ]);
    assert.equal(await ensureWorkspace(t.db, remote, user), 'personal');

    const linked = fakeRemote([
      { workspaceId: 'personal', role: 'owner', planType: 'residential', planTier: 'solo', maxLinked: 1 },
      { workspaceId: 'duo-ws', role: 'partner', planType: 'residential', planTier: 'duo', maxLinked: 2 },
    ]);
    assert.equal(await ensureWorkspace(t.db, linked, user), 'duo-ws');
    assert.deepEqual(linked.calls, ['memberships']);
    assert.equal(await activeWorkspaceId(t.db), 'duo-ws');
  });

  it('prefers a Commercial Fleet seat over a later Residential Duo seat', () => {
    assert.equal(
      preferredWorkspaceId('personal', [
        { workspaceId: 'personal', role: 'owner', planType: 'residential', planTier: 'solo', maxLinked: 1 },
        { workspaceId: 'fleet-ws', role: 'technician', planType: 'industrial', planTier: 'fleet', maxLinked: 999 },
        { workspaceId: 'duo-ws', role: 'partner', planType: 'residential', planTier: 'duo', maxLinked: 2 },
      ]),
      'fleet-ws',
    );
  });

  it('creates a residential workspace unless the plan is commercial', async () => {
    const business = await setup();
    await setAccountType(business.db, 'business');
    const b = fakeRemote();
    await ensureWorkspace(business.db, b, user);
    assert.equal((b.created[0] as WorkspacePlan).type, 'residential');

    const commercial = await setup();
    await activateSubscription(commercial.db, {
      ownerId: user.id,
      tierId: 'INDUSTRIAL_SOLO',
      name: 'Commercial Solo',
      priceAud: 9.99,
      maxScreens: 1,
      startedAt: '2026-11-01',
      renewsAt: '2026-12-01',
    });
    const c = fakeRemote();
    await ensureWorkspace(commercial.db, c, user);
    assert.equal((c.created[0] as WorkspacePlan).type, 'industrial');

    const duo = await setup();
    await activateSubscription(duo.db, {
      ownerId: user.id,
      tierId: 'RESIDENTIAL_DUO',
      name: 'Residential Duo',
      priceAud: 6.99,
      maxScreens: 2,
      startedAt: '2026-11-01',
      renewsAt: '2026-12-01',
    });
    const d = fakeRemote();
    await ensureWorkspace(duo.db, d, user);
    assert.deepEqual(
      { tier: (d.created[0] as WorkspacePlan).planTier, seats: (d.created[0] as WorkspacePlan).maxSeats },
      { tier: 'duo', seats: 2 }
    );
  });

  it('does not publish a plan the device cannot know', () => {
    assert.equal(shouldPublishPlan(false, false), false);
    assert.equal(shouldPublishPlan(true, false), true);
    assert.equal(shouldPublishPlan(false, true), true);
  });

  it('does not publish an inherited plan, or any plan from a linked seat', () => {
    assert.equal(shouldSyncWorkspacePlan({ role: 'partner', inherited: true, hasLocalSubscription: true, storeAvailable: true }), false);
    assert.equal(shouldSyncWorkspacePlan({ role: 'technician', inherited: true, hasLocalSubscription: true, storeAvailable: true }), false);
    assert.equal(shouldSyncWorkspacePlan({ role: 'owner', inherited: false, hasLocalSubscription: true, storeAvailable: false }), true);
    assert.equal(shouldSyncWorkspacePlan({ role: 'owner', inherited: true, hasLocalSubscription: true, storeAvailable: true }), false);
  });

  it('maps every plan to a tier and seat count', () => {
    assert.deepEqual(planFromSubscription('RESIDENTIAL_SINGLE', 'residential'), { type: 'residential', planTier: 'solo', maxSeats: 1 });
    assert.deepEqual(planFromSubscription('RESIDENTIAL_DUO', 'residential'), { type: 'residential', planTier: 'duo', maxSeats: 2 });
    assert.deepEqual(planFromSubscription('INDUSTRIAL_SOLO', 'residential'), { type: 'industrial', planTier: 'solo', maxSeats: 1 });
    assert.deepEqual(planFromSubscription('INDUSTRIAL_FLEET', 'residential'), { type: 'industrial', planTier: 'fleet', maxSeats: 999 });
    assert.deepEqual(planFromSubscription(null, 'industrial'), { type: 'industrial', planTier: 'solo', maxSeats: 1 });
  });

  it('tells the server about a plan change once, not on every sync', async () => {
    const t = await setup();
    const remote = fakeRemote();
    await ensureWorkspace(t.db, remote, { id: 'u1' }); // created as solo
    remote.calls.length = 0;
    await syncWorkspacePlan(t.db, remote, 'ws-new', 'u1');
    assert.deepEqual(remote.calls, [], 'unchanged plan sends nothing');

    await activateSubscription(t.db, {
      ownerId: 'u1',
      tierId: 'RESIDENTIAL_DUO',
      name: 'Residential Duo',
      priceAud: 6.99,
      maxScreens: 2,
      startedAt: '2026-11-02',
      renewsAt: '2026-12-02',
    });
    assert.equal((await currentPlan(t.db, 'u1')).planTier, 'duo');
    await syncWorkspacePlan(t.db, remote, 'ws-new', 'u1');
    await syncWorkspacePlan(t.db, remote, 'ws-new', 'u1');
    assert.deepEqual(remote.calls, ['update:ws-new:duo:2']);
  });

  it('keeps an earlier account plan off a later account', async () => {
    const t = await setup();
    t.raw.prepare(`INSERT INTO app_meta (key, value) VALUES ('sync.workspace.original', 'ws-old')`).run();
    t.raw.prepare(`INSERT INTO app_meta (key, value) VALUES ('sync.workspace.someoneelse', 'ws-other')`).run();
    t.raw
      .prepare(
        `INSERT INTO subscriptions (
           id, tier_id, name, price_aud, billing_interval, max_screens, is_active, started_at, renews_at, owner_id
         ) VALUES ('sub-old', 'RESIDENTIAL_DUO', 'Residential Duo', 6.99, 'monthly', 2, 1, '2026-11-20', '2026-12-20', NULL)`
      )
      .run();
    await claimUnownedPlan(t.db);

    const later = fakeRemote();
    await ensureWorkspace(t.db, later, { id: 'later', email: 'patelyaar_4u@yahoo.co.in' });
    assert.equal((later.created[0] as WorkspacePlan).planTier, 'solo');
    assert.equal((later.created[0] as WorkspacePlan).maxSeats, 1);
    assert.equal((await getActiveSubscription(t.db, 'later'))?.tierId, undefined);
    assert.equal((await getActiveSubscription(t.db, 'original'))?.tierId, 'RESIDENTIAL_DUO');
  });

  it('does not publish a plan this phone inherited onto its workspace', async () => {
    const t = await setup();
    await activateSubscription(t.db, {
      ownerId: 'u1',
      tierId: 'RESIDENTIAL_DUO',
      name: 'Residential Duo',
      priceAud: 6.99,
      maxScreens: 2,
      startedAt: '2026-11-02',
      renewsAt: '2026-12-02',
    });
    await dbRun(t.db, 'INSERT INTO app_meta (key, value) VALUES (?, ?)', ['sync.inherited_plan.u1', 'RESIDENTIAL_DUO']);
    const remote = fakeRemote();
    await syncWorkspacePlan(t.db, remote, 'personal', 'u1');
    assert.deepEqual(remote.calls, []);
  });
});
