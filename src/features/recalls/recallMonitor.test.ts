import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { runMigrations } from '@/db/connection';
import { MIGRATIONS } from '@/db/migrations';
import { makeAsset } from '@/test/factories';
import { createTestDb } from '@/test/sqliteTestDb';

import { alertForMatch, MAX_SEPARATE_ALERTS, pairKey, planAlerts, type RecallAlert } from './recallAlerts';
import { fetchRecalls, parseGlobalFeed, type FetchLike } from './recallFeeds';
import { runRecallMonitor } from './recallMonitor';
import { acknowledgeMatches, dismissMatch, loadAcknowledged, loadNotified, loadRecallRaw, markNotified, parseKeySet, parseSaved, refreshRecalls, type SavedRecalls } from './recallStore';
import { matchOne, type Recall } from './recalls';

const NOW = 1_800_000_000_000;

function recall(id: string, overrides: Partial<Recall> = {}): Recall {
  return {
    id,
    source: 'cpsc',
    country: 'US',
    title: 'Acme Spark Kettle recalled',
    summary: '',
    url: 'https://example.test/notice',
    date: '2026-12-01',
    hazard: 'Burn hazard',
    products: [{ name: 'Spark Kettle', model: 'SK-2200' }],
    ...overrides,
  };
}

async function setup(saved: Recall[]) {
  const { db, raw } = createTestDb();
  await runMigrations(db, MIGRATIONS);
  const list: SavedRecalls = { recalls: saved, checkedAt: NOW - 60_000, sources: ['cpsc'] };
  raw.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run('recalls:list', JSON.stringify(list));
  const insert = raw.prepare(
    `INSERT INTO assets (id, name, brand, model_number, category, serial_number, purchase_price_cents, purchase_date,
      warranty_end_date, photo_uri, receipt_uri, location, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'appliances', '', 5000, '2026-01-01', '2028-01-01', '', '', 'Kitchen', 'unverified', ?, ?)`
  );
  insert.run('kettle', 'Kitchen kettle', 'Acme', 'SK-2200', NOW, NOW);
  return { db, raw };
}

function recorder(delivered = true) {
  const sent: RecallAlert[][] = [];
  return {
    sent,
    notify: async (alerts: RecallAlert[]) => {
      sent.push(alerts);
      return delivered;
    },
  };
}

const options = { today: '2026-12-09', now: NOW };

describe('worldwide feed reading', () => {
  const body = {
    agencies: ['safetygate', 'opss', 'nonsense'],
    recalls: [
      {
        id: 'safetygate:SR/1',
        agency: 'safetygate',
        country: 'EU',
        title: 'Helmo Puro Slider (Motorcycle helmet)',
        brand: 'Helmo',
        model: 'PS-900',
        hazard: 'Slips off the head',
        remedy: 'Ban on marketing',
        publishedAt: '2026-07-17',
        url: 'https://ec.europa.eu/x',
      },
      { id: 'x:1', agency: 'unknown-agency', title: 'Skipped' },
      { id: '', agency: 'cpsc', title: 'No id' },
    ],
  };

  it('turns the feed into notices and skips unreadable or unknown ones', () => {
    const feed = parseGlobalFeed(body);
    assert.deepEqual(feed?.agencies, ['safetygate', 'opss']);
    assert.equal(feed?.recalls.length, 1);
    const [helmet] = feed?.recalls ?? [];
    assert.equal(helmet?.source, 'safetygate');
    assert.equal(helmet?.brand, 'Helmo');
    assert.deepEqual(helmet?.products, [{ name: 'Helmo Puro Slider (Motorcycle helmet)', model: 'PS-900' }]);
  });

  it('returns null for anything that is not a feed', () => {
    assert.equal(parseGlobalFeed(null), null);
    assert.equal(parseGlobalFeed({ error: 'No agency answered.' }), null);
  });

  it('matches by the brand and model the feed supplies', () => {
    const [helmet] = parseGlobalFeed(body)?.recalls ?? [];
    const asset = makeAsset({ name: 'Motorcycle helmet', brand: 'Helmo', modelNumber: 'PS-900' });
    assert.equal(helmet && matchOne(asset, helmet)?.confidence, 'likely');
  });

  it('reads the direct lists only for agencies the worldwide feed did not carry', async () => {
    const asked: string[] = [];
    const fake: FetchLike = (url) => {
      asked.push(url);
      return Promise.resolve({ ok: false, status: 503, text: () => Promise.resolve('') });
    };
    const result = await fetchRecalls('2026-12-09', fake, () => Promise.resolve(body));
    assert.deepEqual(result.reached, ['safetygate', 'opss']);
    assert.equal(asked.length, 2);
    assert.ok(asked.some((url) => url.includes('saferproducts')));
    assert.ok(asked.some((url) => url.includes('productsafety.gov.au')));
  });

  it('falls back to the direct lists when the worldwide feed fails', async () => {
    const fake: FetchLike = (url) =>
      url.includes('saferproducts')
        ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('[]') })
        : Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve('') });
    const result = await fetchRecalls('2026-12-09', fake, () => Promise.reject(new Error('function not deployed')));
    assert.deepEqual(result.reached, ['cpsc']);
  });

  it('reports every agency the worldwide feed lacks as missing, and keeps the saved ones', async () => {
    const { db } = await setup([recall('nz:saved', { source: 'nz', country: 'NZ' })]);
    const offlineDirect: FetchLike = () => Promise.resolve({ ok: false, status: 503, text: () => Promise.resolve('') });
    const outcome = await refreshRecalls(db, '2026-12-09', NOW, offlineDirect, () => Promise.resolve(body));
    assert.equal(outcome.kind, 'updated');
    if (outcome.kind !== 'updated') return;
    assert.deepEqual(outcome.missing, ['oecd', 'cpsc', 'accc', 'healthcanada', 'nz']);
    assert.ok(outcome.saved.recalls.some((entry) => entry.id === 'nz:saved'));
    assert.ok(outcome.saved.recalls.some((entry) => entry.id === 'safetygate:SR/1'));
  });
});

describe('alert planning', () => {
  const asset = makeAsset({ name: 'Kitchen kettle', brand: 'Acme', modelNumber: 'SK-2200' });
  const matchFor = (id: string) => matchOne(asset, recall(id))!;

  it('names the item, the agency and the hazard', () => {
    const alert = alertForMatch(matchFor('cpsc:1'));
    assert.equal(alert.title, 'Recall notice: Kitchen kettle');
    assert.equal(alert.body, 'US CPSC: Burn hazard');
    assert.deepEqual(alert.data, { type: 'recall', assetId: asset.id, recallId: 'cpsc:1' });
  });

  it('sends one alert per match up to the limit, then a single summary', () => {
    const few = Array.from({ length: MAX_SEPARATE_ALERTS }, (_, index) => matchFor(`cpsc:${index}`));
    assert.equal(planAlerts(few).length, MAX_SEPARATE_ALERTS);

    const many = Array.from({ length: MAX_SEPARATE_ALERTS + 1 }, (_, index) => matchFor(`cpsc:${index}`));
    const [summary, ...rest] = planAlerts(many);
    assert.equal(rest.length, 0);
    assert.equal(summary?.title, `${MAX_SEPARATE_ALERTS + 1} possible recalls match your items`);
    assert.deepEqual(summary?.data, { type: 'recall' });
    assert.deepEqual(planAlerts([]), []);
  });

  it('keeps the long hazard text short', () => {
    const long = matchOne(asset, recall('cpsc:long', { hazard: 'x'.repeat(400) }))!;
    assert.ok(alertForMatch(long).body.length < 140);
  });
});

describe('recall monitor', () => {
  it('announces a match once, then stays quiet', async () => {
    const { db } = await setup([recall('cpsc:1')]);
    const first = recorder();
    const result = await runRecallMonitor(db, { ...options, notify: first.notify });
    assert.deepEqual(result, { fetched: false, matches: 1, alerted: 1 });
    assert.equal(first.sent.length, 1);
    assert.equal(first.sent[0]?.[0]?.title, 'Recall notice: Kitchen kettle');
    assert.ok((await loadNotified(db)).has('kettle:cpsc:1'));

    const second = recorder();
    const again = await runRecallMonitor(db, { ...options, notify: second.notify });
    assert.deepEqual(again, { fetched: false, matches: 1, alerted: 0 });
    assert.equal(second.sent.length, 0);
  });

  it('announces only the notice that is new on a later run', async () => {
    const { db, raw } = await setup([recall('cpsc:1')]);
    await runRecallMonitor(db, { ...options, notify: recorder().notify });

    const list: SavedRecalls = { recalls: [recall('cpsc:1'), recall('cpsc:2', { date: '2026-12-08' })], checkedAt: NOW, sources: ['cpsc'] };
    raw.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run('recalls:list', JSON.stringify(list));
    const next = recorder();
    const result = await runRecallMonitor(db, { ...options, notify: next.notify });
    assert.equal(result.alerted, 1);
    assert.equal(next.sent[0]?.[0]?.data.recallId, 'cpsc:2');
  });

  it('tries again when delivery failed, for example with notifications off', async () => {
    const { db } = await setup([recall('cpsc:1')]);
    const denied = recorder(false);
    const result = await runRecallMonitor(db, { ...options, notify: denied.notify });
    assert.equal(result.alerted, 0);
    assert.equal((await loadNotified(db)).size, 0);

    const allowed = recorder();
    assert.equal((await runRecallMonitor(db, { ...options, notify: allowed.notify })).alerted, 1);
  });

  it('skips pairs marked "not my item"', async () => {
    const { db } = await setup([recall('cpsc:1')]);
    await dismissMatch(db, 'kettle:cpsc:1');
    const quiet = recorder();
    const result = await runRecallMonitor(db, { ...options, notify: quiet.notify });
    assert.deepEqual(result, { fetched: false, matches: 0, alerted: 0 });
    assert.equal(quiet.sent.length, 0);
  });

  it('refreshes an old list from the worldwide feed before matching', async () => {
    const { db, raw } = await setup([]);
    raw.prepare('INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)').run(
      'recalls:list',
      JSON.stringify({ recalls: [], checkedAt: NOW - 5 * 3_600_000, sources: [] })
    );
    const feed = {
      agencies: ['opss'],
      recalls: [{ id: 'opss:/k', agency: 'opss', country: 'GB', title: 'Acme Spark Kettle recall', brand: 'Acme', model: 'SK-2200', hazard: 'Burn hazard', remedy: '', publishedAt: '2026-12-08', url: '' }],
    };
    const offline: FetchLike = () => Promise.reject(new Error('Network request failed'));
    const sink = recorder();
    const result = await runRecallMonitor(db, { ...options, notify: sink.notify, fetchImpl: offline, globalFeed: () => Promise.resolve(feed) });
    assert.deepEqual(result, { fetched: true, matches: 1, alerted: 1 });
    assert.equal(sink.sent[0]?.[0]?.body, 'UK OPSS: Burn hazard');
  });
});

describe('recall key sets', () => {
  it('keeps acknowledged pairs apart from dismissed ones and exposes them as live text', async () => {
    const { db } = await setup([]);
    await acknowledgeMatches(db, ['a:1', 'b:2']);
    await dismissMatch(db, 'c:3');
    assert.deepEqual([...(await loadAcknowledged(db))], ['a:1', 'b:2']);

    const raw = await loadRecallRaw(db);
    assert.deepEqual([...parseKeySet(raw.acknowledged)], ['a:1', 'b:2']);
    assert.deepEqual([...parseKeySet(raw.dismissed)], ['c:3']);
    assert.equal(parseSaved(raw.list).recalls.length, 0);
  });

  it('stores the pair key the banners and notifications share', async () => {
    const asset = makeAsset({ id: 'k', name: 'Kettle', brand: 'Acme', modelNumber: 'SK-2200' });
    const match = matchOne(asset, recall('cpsc:9'))!;
    assert.equal(pairKey(match), 'k:cpsc:9');
    const { db } = await setup([]);
    await markNotified(db, [pairKey(match)]);
    assert.ok((await loadNotified(db)).has('k:cpsc:9'));
  });

  it('survives unreadable stored text', () => {
    assert.equal(parseKeySet('{oops').size, 0);
    assert.deepEqual(parseSaved('{oops').recalls, []);
  });
});
