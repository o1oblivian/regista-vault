import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { rowToAsset } from '@/db/mappers';
import { MIGRATIONS } from '@/db/migrations';
import { moveToBin, restoreFromBin } from '@/db/repositories/bin';
import { brandCategoryHistory } from '@/db/repositories/categoryHistory';
import { deleteDocument, listBinnedDocuments } from '@/db/repositories/documentBin';
import { updatePurchaseDetails } from '@/db/repositories/intake';
import { completeMaintenance, listMaintenance, saveNextServiceSchedule, scheduleMaintenance } from '@/db/repositories/maintenance';
import { recallProduct, rememberFromItem } from '@/db/repositories/productMemory';
import { markSold } from '@/db/repositories/saleRecord';
import { assertVaultEditable, outsideVaultIds, vaultItemId, VaultLockedError } from '@/db/repositories/vaultAccess';
import type { AssetRow } from '@/db/rows';
import { beginVaultEditing, endVaultEditing, isVaultLocked, lockVault, setDeviceHasNoLock, subscribeToVault, unlockVault, vaultEditingId, vaultsLeft, vaultsReturned } from '@/db/vaultSession';
import { RELOCK_AFTER_MS } from '@/domain/vault/relock';
import { canEditItem, isVaultItem, visibleItems, visibleRecords } from '@/domain/vault/vaultPrivacy';
import { filterAssets } from '@/features/assets/logic/assetSelectors';
import { addResaleEstimate } from '@/features/assets/resale/resale';
import { computeCategoryBreakdown } from '@/features/assets/logic/categoryBreakdown';
import { portfolioForHome } from '@/features/assets/logic/samplePreview';
import { summarizeMaintenance } from '@/features/maintenance/logic/groupMaintenance';
import { alertForMatch, planAlerts } from '@/features/recalls/recallAlerts';
import type { RecallMatch } from '@/features/recalls/recalls';
import { buildReminderPlan } from '@/features/reminders/reminderPlan';
import { createTestDb } from '@/test/sqliteTestDb';

const NOW = 1_800_000_000_000;

beforeEach(() => {
  setDeviceHasNoLock(false);
  lockVault('documents');
  lockVault('luxury');
  endVaultEditing();
});

/** A fridge outside the Vault, a watch in it by category, and a guitar in it because of how it was filed. */
async function setup() {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const insert = raw.prepare(
    `INSERT INTO assets (id, name, brand, model_number, category, filed_as, purchase_price_cents, purchase_date,
      warranty_end_date, photo_uri, location, created_at, updated_at)
     VALUES (?, ?, ?, 'M1', ?, ?, ?, '2026-01-01', '2028-01-01', '', 'Home', ?, ?)`
  );
  insert.run('fridge', 'Kitchen Fridge', 'LG', 'appliances', null, 100_000, NOW, NOW);
  insert.run('watch', 'Submariner', 'Rolex', 'watches', 'work', 1_500_000, NOW, NOW);
  insert.run('guitar', 'Signed Guitar', 'Fender', 'tech', 'collectible', 500_000, NOW, NOW);
  const service = raw.prepare(`INSERT INTO maintenance_records (id, asset_id, title, due_date, created_at) VALUES (?, ?, 'Clean', '2020-01-01', ?)`);
  const paper = raw.prepare(`INSERT INTO documents (id, asset_id, kind, title, file_uri, created_at) VALUES (?, ?, 'manual', ?, ?, ?)`);
  for (const id of ['fridge', 'watch', 'guitar']) {
    service.run(`service-${id}`, id, NOW);
    paper.run(`paper-${id}`, id, `${id} paper`, `file:///${id}.pdf`, NOW);
  }
  const assets = () => (raw.prepare('SELECT * FROM assets WHERE deleted_at IS NULL').all() as unknown as AssetRow[]).map(rowToAsset);
  return { db, raw, assets };
}

const ids = (items: readonly { id: string }[]) => items.map((item) => item.id).sort();

describe('the two Vault locks', () => {
  const state = () => ({ documents: isVaultLocked('documents'), luxury: isVaultLocked('luxury') });

  it('open and close on their own, and tell every screen', () => {
    assert.deepEqual(state(), { documents: true, luxury: true });
    const seen: boolean[] = [];
    const stop = subscribeToVault(() => seen.push(isVaultLocked('luxury')));
    unlockVault('documents');
    assert.deepEqual(state(), { documents: false, luxury: true });
    unlockVault('luxury');
    lockVault('documents');
    assert.deepEqual(state(), { documents: true, luxury: false });
    lockVault('luxury');
    stop();
    unlockVault('luxury');
    assert.deepEqual(seen, [true, false, false, true]);
  });

  it('each keep their own time in the background', () => {
    unlockVault('documents');
    vaultsLeft(0);
    // Unlocked later, so its clock starts later: the first is due to lock and this one is not.
    unlockVault('luxury');
    vaultsLeft(RELOCK_AFTER_MS / 2);
    vaultsReturned(RELOCK_AFTER_MS);
    assert.deepEqual(state(), { documents: true, luxury: false });
  });

  it('a quick switch away locks neither, and does not count towards the next one', () => {
    unlockVault('documents');
    unlockVault('luxury');
    vaultsLeft(0);
    vaultsReturned(RELOCK_AFTER_MS - 1);
    vaultsLeft(RELOCK_AFTER_MS);
    vaultsReturned(RELOCK_AFTER_MS + 1);
    assert.deepEqual(state(), { documents: false, luxury: false });
  });

  it('stays open only on a phone with no screen lock', () => {
    setDeviceHasNoLock(true);
    assert.equal(isVaultLocked(), false);
    setDeviceHasNoLock(false);
    assert.equal(isVaultLocked(), true);
  });
});

describe('what is shown while the Vault is locked', () => {
  it('ALL leaves out items filed as luxury and items in a luxury category', async () => {
    const { assets } = await setup();
    assert.deepEqual(ids(visibleItems(assets(), true)), ['fridge']);
    assert.deepEqual(ids(visibleItems(assets(), false)), ['fridge', 'guitar', 'watch']);
  });

  it('the headline total is the same locked or not, and says when it counts locked items', async () => {
    const { assets } = await setup();
    const open = portfolioForHome(assets(), 'all', assets());
    const locked = portfolioForHome(visibleItems(assets(), true), 'all', assets());
    assert.ok(open.stats.totalValue > 0);
    assert.equal(locked.stats.totalValue, open.stats.totalValue);
    assert.equal(locked.includesLocked, true);
    assert.equal(open.includesLocked, false);
    // The chart and a chosen category do not say what is locked away.
    assert.deepEqual(locked.stats.breakdown.map((slice) => slice.category), ['appliances']);
    assert.equal(portfolioForHome(visibleItems(assets(), true), 'watches', assets()).stats.totalValue, 0);
  });

  it('the breakdown lists only what is outside the Vault', async () => {
    const { assets } = await setup();
    const sum = (locked: boolean) => computeCategoryBreakdown(visibleItems(assets(), locked)).map((slice) => slice.category).sort();
    assert.deepEqual(sum(true), ['appliances']);
    assert.deepEqual(sum(false), ['appliances', 'tech', 'watches']);
  });

  it('Search does not find a Vault item by name or brand, or by choosing its category', async () => {
    const { assets } = await setup();
    const search = (query: string, locked: boolean) => ids(filterAssets(visibleItems(assets(), locked), 'all', query));
    for (const query of ['Submariner', 'Rolex', 'Signed Guitar']) {
      assert.deepEqual(search(query, true), [], query);
      assert.equal(search(query, false).length, 1, query);
    }
    assert.deepEqual(filterAssets(visibleItems(assets(), true), 'watches', ''), []);
    assert.deepEqual(search('Fridge', true), ['fridge']);
  });

  it('Maintenance, overdue counts and papers leave Vault items out', async () => {
    const { db } = await setup();
    const services = await listMaintenance(db);
    assert.deepEqual(ids(visibleRecords(services, true)), ['service-fridge']);
    assert.equal(summarizeMaintenance(visibleRecords(services, true)).overdue, 1);
    assert.equal(summarizeMaintenance(visibleRecords(services, false)).overdue, 3);

    unlockVault('luxury');
    beginVaultEditing('watch');
    for (const id of ['fridge', 'watch']) await deleteDocument(db, `paper-${id}`);
    assert.deepEqual(ids(visibleRecords(await listBinnedDocuments(db), true)), ['paper-fridge']);
  });

  it('suggestions and remembered products do not give a Vault item away', async () => {
    const { db } = await setup();
    await rememberFromItem(db, { name: 'Signed Guitar', brand: 'Fender', modelNumber: 'STRAT-62', category: 'tech', recordClass: 'collectible', specs: {} });
    assert.equal(await recallProduct(db, { modelNumber: 'STRAT-62' }), null);
    assert.deepEqual(await brandCategoryHistory(db, 'Rolex'), {});
    unlockVault('luxury');
    assert.equal((await recallProduct(db, { modelNumber: 'STRAT-62' }))?.name, 'Signed Guitar');
    assert.deepEqual(await brandCategoryHistory(db, 'Rolex'), { watches: 1 });
  });
});

describe('changing a Luxury item', () => {
  it('shows edit controls only for the item opened from inside the unlocked Vault', async () => {
    const { assets } = await setup();
    const editable = () => ids(assets().filter((asset) => canEditItem(asset, vaultEditingId())));
    assert.deepEqual(editable(), ['fridge'], 'locked');
    unlockVault('luxury');
    assert.deepEqual(editable(), ['fridge'], 'unlocked, but seen from ALL');
    beginVaultEditing('watch');
    assert.deepEqual(editable(), ['fridge', 'watch'], 'opened from the Luxury tab');
    endVaultEditing();
    assert.deepEqual(editable(), ['fridge'], 'left again');
    beginVaultEditing('watch');
    lockVault('luxury');
    unlockVault('documents');
    assert.deepEqual(editable(), ['fridge'], 'the documents Vault gives no access');
  });

  for (const unlocked of [false, true]) it(`is refused ${unlocked ? 'when unlocked but opened from outside' : 'while locked'}, and changes nothing`, async () => {
    if (unlocked) unlockVault('luxury');
    else unlockVault('documents');
    const { db, raw } = await setup();
    const dump = () => JSON.stringify(['assets', 'documents', 'maintenance_records', 'app_meta'].map((table) => raw.prepare(`SELECT * FROM ${table}`).all()));
    const before = dump();
    for (const id of ['watch', 'guitar']) {
      const attempts = [
        () => assertVaultEditable(db, 'asset', id),
        () => moveToBin(db, id),
        () => saveNextServiceSchedule(db, id, '2027-01-01'),
        () => addResaleEstimate(db, id, { at: '2026-01-01', value: 5 }),
        () => updatePurchaseDetails(db, id, { price: 1, date: '2026-01-01' }),
        () => markSold(db, id, { price: 1, at: NOW }),
        () => scheduleMaintenance(db, id, { title: 'Service', dueDate: '2027-01-01' }),
        () => completeMaintenance(db, `service-${id}`, {}),
        () => deleteDocument(db, `paper-${id}`),
      ];
      for (const attempt of attempts) await assert.rejects(attempt, VaultLockedError);
    }
    assert.equal(dump(), before);
  });

  it('is allowed from inside the Vault, and always for other items', async () => {
    const { db, assets } = await setup();
    await moveToBin(db, 'fridge');
    unlockVault('luxury');
    beginVaultEditing('watch');
    await assert.rejects(() => moveToBin(db, 'guitar'), VaultLockedError);
    await moveToBin(db, 'watch');
    assert.deepEqual(ids(assets()), ['guitar']);
    endVaultEditing();
    lockVault('luxury');
    await assert.rejects(() => restoreFromBin(db, 'watch'), VaultLockedError);
    unlockVault('luxury');
    await restoreFromBin(db, 'watch');
    assert.deepEqual(ids(assets()), ['guitar', 'watch']);
  });

  it('emptying the bin leaves Luxury items in it', async () => {
    const { db } = await setup();
    const all = ['fridge', 'watch', 'guitar'];
    assert.deepEqual(await outsideVaultIds(db, 'asset', all), ['fridge']);
    unlockVault('luxury');
    assert.deepEqual(await outsideVaultIds(db, 'asset', all), ['fridge']);
  });

  it('the SQL rule and the screen rule agree', async () => {
    const { db, assets } = await setup();
    for (const asset of assets()) assert.equal(await vaultItemId(db, 'asset', asset.id), isVaultItem(asset) ? asset.id : null);
    assert.equal(await vaultItemId(db, 'asset', 'missing'), null);
    assert.equal(await vaultItemId(db, 'document', 'paper-watch'), 'watch');
  });
});

describe('notifications', () => {
  it('still remind about a Vault item, without naming it or offering buttons', async () => {
    const { db, assets } = await setup();
    const maintenance = (await listMaintenance(db)).map((item) => ({ ...item, dueDate: '2027-06-01' }));
    const plan = buildReminderPlan({ assets: assets(), maintenance, now: new Date('2027-01-01T00:00:00') });
    const vault = plan.filter((reminder) => reminder.assetId !== 'fridge');
    assert.ok(vault.some((reminder) => reminder.id.startsWith('service:')));
    assert.ok(vault.some((reminder) => reminder.id.startsWith('warranty:')));
    assert.doesNotMatch(JSON.stringify(vault), /Submariner|Rolex|Guitar/);
    assert.ok(vault.every((reminder) => reminder.category === undefined));
    assert.match(JSON.stringify(plan), /Kitchen Fridge/);
  });

  it('recall alerts do not name one either', async () => {
    const { assets } = await setup();
    const recall = { id: 'r1', title: 'Submariner recall', hazard: 'Submariner clasp' };
    const matches = assets().map((asset) => ({ asset, recall }) as unknown as RecallMatch);
    const watch = matches.find((match) => match.asset.id === 'watch');
    assert.ok(watch);
    assert.doesNotMatch(JSON.stringify(alertForMatch(watch)), /Submariner|Rolex/);
    const many = [...matches, ...matches.map((match) => ({ ...match, recall: { ...match.recall, id: 'r2' } }))];
    assert.doesNotMatch(JSON.stringify(planAlerts(many)), /Submariner|Guitar/);
  });
});
