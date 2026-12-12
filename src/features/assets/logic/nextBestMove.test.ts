import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { makeAsset, makeMaintenanceItem } from '@/test/factories';
import type { VaultDocument } from '@/types/asset';

import { MAX_MOVES, selectNextMoves, selectUpcomingEvents } from './nextBestMove';
import { computeSpaces, isInSpace } from './spaces';

const TODAY = '2026-06-15';

/** The single most useful move, which is the first of the list. */
const selectNextBestMove = (input: Parameters<typeof selectNextMoves>[0]) => selectNextMoves(input)[0]!;

/** An asset with every proof item present, so it never produces a suggestion. */
const documented = (overrides = {}) =>
  makeAsset({
    serialNumber: 'SN1',
    photoUrl: 'file:///photo.jpg',
    receiptUrl: 'file:///receipt.jpg',
    warrantyProvider: 'Maker',
    ...overrides,
  });

const doc = (assetId: string, kind: VaultDocument['kind']): VaultDocument => ({
  id: `${assetId}-${kind}`,
  assetId,
  kind,
  title: kind,
  fileUri: 'file:///x',
  createdAt: 0,
});

const claimReadyDocs = (assetId: string) => [doc(assetId, 'warranty'), doc(assetId, 'manual')];

describe('selectNextBestMove', () => {
  it('invites the first item when the collection is empty', () => {
    assert.equal(selectNextBestMove({ assets: [], maintenance: [], documents: [], today: TODAY }).kind, 'empty');
  });

  it('puts an overdue or imminent service first, most overdue leading', () => {
    const asset = documented();
    const move = selectNextBestMove({
      assets: [asset],
      maintenance: [
        makeMaintenanceItem({ id: 'soon', assetId: asset.id, dueDate: '2026-06-20' }),
        makeMaintenanceItem({ id: 'late', assetId: asset.id, dueDate: '2026-06-01' }),
        makeMaintenanceItem({ id: 'far', assetId: asset.id, dueDate: '2026-12-01' }),
      ],
      documents: [],
      today: TODAY,
    });
    assert.equal(move.kind, 'service');
    assert.equal(move.kind === 'service' && move.item.id, 'late');
    assert.equal(move.kind === 'service' && move.daysUntilDue, -14);
  });

  it('ignores completed and distant services', () => {
    const asset = documented();
    const move = selectNextBestMove({
      assets: [asset],
      maintenance: [
        makeMaintenanceItem({ assetId: asset.id, dueDate: '2026-06-01', completedDate: '2026-06-02' }),
        makeMaintenanceItem({ assetId: asset.id, dueDate: '2026-09-01' }),
      ],
      documents: claimReadyDocs(asset.id),
      today: TODAY,
    });
    assert.equal(move.kind, 'done');
  });

  it('flags the warranty ending soonest inside 30 days, and not one that already ended', () => {
    const ended = documented({ warrantyEndDate: '2026-06-01' });
    const later = documented({ warrantyEndDate: '2026-07-10' });
    const sooner = documented({ warrantyEndDate: '2026-06-20' });
    const move = selectNextBestMove({
      assets: [ended, later, sooner],
      maintenance: [],
      documents: [],
      today: TODAY,
    });
    assert.equal(move.kind, 'warranty');
    assert.equal(move.kind === 'warranty' && move.asset.id, sooner.id);
    assert.equal(move.kind === 'warranty' && move.daysRemaining, 5);
  });

  it('suggests the best missing document for the weakest record', () => {
    const strong = documented();
    const weak = makeAsset({ name: 'Weak', purchasePrice: 900 });
    const move = selectNextBestMove({
      assets: [strong, weak],
      maintenance: [],
      documents: [doc(strong.id, 'warranty')],
      today: TODAY,
    });
    assert.equal(move.kind, 'proof');
    assert.equal(move.kind === 'proof' && move.asset.id, weak.id);
    assert.equal(move.kind === 'proof' && move.step.key, 'receipt');
  });

  it('breaks a score tie by the higher purchase price', () => {
    const cheap = makeAsset({ purchasePrice: 50 });
    const dear = makeAsset({ purchasePrice: 5000 });
    const move = selectNextBestMove({ assets: [cheap, dear], maintenance: [], documents: [], today: TODAY });
    assert.equal(move.kind === 'proof' && move.asset.id, dear.id);
  });

  it('says done when everything is claim-ready', () => {
    const asset = documented();
    const move = selectNextBestMove({
      assets: [asset],
      maintenance: [],
      documents: claimReadyDocs(asset.id),
      today: TODAY,
    });
    assert.equal(move.kind, 'done');
  });
});

describe('selectNextMoves', () => {
  it('lists services, then ending warranties, then weak records, each group best first', () => {
    const service = documented({ id: 'a-service' });
    const expiring = documented({ id: 'b-expiring', warrantyEndDate: '2026-06-20' });
    const weak = makeAsset({ id: 'c-weak' });
    const moves = selectNextMoves({
      assets: [service, expiring, weak],
      maintenance: [makeMaintenanceItem({ id: 'm1', assetId: service.id, dueDate: '2026-06-16' })],
      documents: claimReadyDocs(service.id).concat(claimReadyDocs(expiring.id)),
      today: TODAY,
    });
    assert.deepEqual(moves.map((move) => move.kind), ['service', 'warranty', 'proof']);
  });

  it('is a single done card when nothing needs doing', () => {
    const asset = documented();
    const moves = selectNextMoves({ assets: [asset], maintenance: [], documents: claimReadyDocs(asset.id), today: TODAY });
    assert.deepEqual(moves.map((move) => move.kind), ['done']);
  });

  it('offers one record to strengthen, not one card per item', () => {
    const assets = Array.from({ length: 4 }, (_, index) => makeAsset({ id: `weak-${index}` }));
    const moves = selectNextMoves({ assets, maintenance: [], documents: [], today: TODAY });
    assert.equal(moves.length, 1);
    assert.equal(moves[0]?.kind, 'proof');
  });

  it('never offers more than the cap', () => {
    const assets = Array.from({ length: 8 }, (_, index) => documented({ id: `due-${index}` }));
    const maintenance = assets.map((asset) =>
      makeMaintenanceItem({ id: `m-${asset.id}`, assetId: asset.id, dueDate: '2026-06-01' }),
    );
    assert.equal(selectNextMoves({ assets, maintenance, documents: [], today: TODAY }).length, MAX_MOVES);
  });

  it('asks about a listing whose check-in has arrived, and leaves a sold collection with nothing to do', () => {
    const listed = makeAsset({
      id: 'listed',
      name: 'Barista',
      listingStatus: 'listed',
      listingCheckAt: Date.parse('2026-06-15T09:00:00'),
    });
    const moves = selectNextMoves({
      assets: [documented({ id: 'ready' }), listed],
      maintenance: [],
      documents: claimReadyDocs('ready'),
      today: TODAY,
    });
    assert.equal(moves[0]?.kind, 'listing');
    if (moves[0]?.kind === 'listing') assert.equal(moves[0].asset.name, 'Barista');
    assert.equal(
      selectNextMoves({ assets: [makeAsset({ listingStatus: 'sold' })], maintenance: [], documents: [], today: TODAY })[0]?.kind,
      'done',
    );
  });
});

describe('selectUpcomingEvents', () => {
  it('lists the soonest dates down the page and marks only the near ones critical', () => {
    const soon = documented({ id: 'soon', name: 'Ninja', warrantyEndDate: '2026-06-20' });
    const later = documented({ id: 'later', name: 'Laptop', warrantyEndDate: '2027-12-12' });
    const events = selectUpcomingEvents({
      assets: [later, soon],
      maintenance: [makeMaintenanceItem({ id: 'late', assetId: soon.id, assetName: 'Ninja', title: 'Filter', dueDate: '2026-06-01' })],
      documents: [],
      today: TODAY,
    });
    assert.deepEqual(
      events.map((event) => [event.title, event.when, event.critical]),
      [
        ['Ninja: Filter', 'Overdue', true],
        ['Ninja warranty', 'In 5 days', true],
        ['Laptop warranty', '12 Dec 2027', false],
      ]
    );
  });
});
describe('computeSpaces', () => {
  it('groups by location, most valuable first, merging case and spacing differences', () => {
    const spaces = computeSpaces([
      makeAsset({ location: 'Office', purchasePrice: 100 }),
      makeAsset({ location: ' office ', purchasePrice: 50 }),
      makeAsset({ location: 'Safe', purchasePrice: 900 }),
      makeAsset({ location: '', purchasePrice: 10 }),
    ]);
    assert.deepEqual(spaces, [
      { name: 'Safe', count: 1, total: 900 },
      { name: 'Office', count: 2, total: 150 },
      { name: 'Unsorted', count: 1, total: 10 },
    ]);
  });

  it('matches an asset to a space with the same normalisation', () => {
    assert.equal(isInSpace(makeAsset({ location: ' OFFICE' }), 'Office'), true);
    assert.equal(isInSpace(makeAsset({ location: 'Safe' }), 'Office'), false);
    assert.equal(isInSpace(makeAsset({ location: '' }), 'Unsorted'), true);
  });

  it('returns nothing for an empty collection', () => {
    assert.deepEqual(computeSpaces([]), []);
  });
});
