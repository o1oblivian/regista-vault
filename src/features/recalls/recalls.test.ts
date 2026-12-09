import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fetchRecalls, parseAcccRss, parseCpsc, yearsBack, type FetchLike } from '@/features/recalls/recallFeeds';
import { describeChecked, dismissKey, matchRecalls, type Recall } from '@/features/recalls/recalls';
import { refreshRecalls } from '@/features/recalls/recallStore';
import { makeAsset } from '@/test/factories';
import { createTestDb } from '@/test/sqliteTestDb';

const CPSC_JSON = [
  {
    RecallNumber: '24-101',
    RecallDate: '2026-03-04T00:00:00',
    Title: 'Acme Recalls Spark Kettles Due to Burn Hazard',
    Description: 'The  kettle can overheat.',
    URL: 'https://www.cpsc.gov/Recalls/2024/acme',
    Products: [{ Name: 'Spark Kettle', Model: 'SK-2200', Type: 'Kettle' }],
    Hazards: [{ Name: 'Burn hazard' }],
    Remedies: [{ Name: 'Refund' }],
  },
  { Title: 'No number, skipped' },
  null,
];

const ACCC_XML = `<?xml version="1.0"?><rss><channel>
<item><title><![CDATA[Zed Air Fryer &amp; Oven - recall]]></title><link>https://www.productsafety.gov.au/recall/zed</link>
<description><![CDATA[<p>May <b>overheat</b>.</p>]]></description><pubDate>Mon, 02 Mar 2026 00:00:00 +1100</pubDate><guid>zed-1</guid></item>
</channel></rss>`;

const kettle: Recall = parseCpsc(CPSC_JSON)[0]!;
const fryer: Recall = parseAcccRss(ACCC_XML)[0]!;

describe('feed parsing', () => {
  it('reads CPSC entries and skips malformed ones', () => {
    const list = parseCpsc(CPSC_JSON);
    assert.equal(list.length, 1);
    assert.equal(kettle.id, 'cpsc:24-101');
    assert.equal(kettle.date, '2026-03-04');
    assert.equal(kettle.summary, 'The kettle can overheat.');
    assert.equal(kettle.hazard, 'Burn hazard');
    assert.deepEqual(kettle.products, [{ name: 'Spark Kettle', model: 'SK-2200' }]);
  });

  it('survives non-array JSON', () => {
    assert.deepEqual(parseCpsc({ error: 'nope' }), []);
  });

  it('reads ACCC RSS, decoding CDATA, entities and markup', () => {
    assert.equal(fryer.title, 'Zed Air Fryer & Oven - recall');
    assert.equal(fryer.summary, 'May overheat .');
    assert.equal(fryer.date, '2026-03-01');
    assert.equal(fryer.id, 'accc:zed-1');
  });

  it('computes a date range start safely', () => {
    assert.equal(yearsBack('2028-02-29', 2), '2026-02-28');
  });
});

describe('fetchRecalls', () => {
  const ok = (body: string) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(body) });
  const blocked = () => Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve('') });

  it('keeps the CPSC list when the ACCC feed is blocked', async () => {
    const fake: FetchLike = (url) => (url.includes('saferproducts') ? ok(JSON.stringify(CPSC_JSON)) : blocked());
    const result = await fetchRecalls('2026-10-24', fake);
    assert.deepEqual(result.reached, ['cpsc']);
    assert.equal(result.recalls.length, 1);
  });

  it('reports nothing reached, without throwing, when offline', async () => {
    const offline: FetchLike = () => Promise.reject(new Error('Network request failed'));
    const result = await fetchRecalls('2026-10-24', offline);
    assert.deepEqual(result, { recalls: [], reached: [] });
  });

  it('treats an HTML error page as unreachable', async () => {
    const fake: FetchLike = () => ok('<html>Access denied</html>');
    const result = await fetchRecalls('2026-10-24', fake);
    assert.deepEqual(result.reached, []);
  });
});

describe('describeChecked', () => {
  const now = 1_000_000_000_000;
  it('speaks in minutes, hours and days', () => {
    assert.equal(describeChecked(null, now), 'Never checked');
    assert.equal(describeChecked(now - 30_000, now), 'Checked just now');
    assert.equal(describeChecked(now - 10 * 60_000, now), 'Checked 10m ago');
    assert.equal(describeChecked(now - 5 * 3_600_000, now), 'Checked 5h ago');
    assert.equal(describeChecked(now - 72 * 3_600_000, now), 'Checked 3d ago');
  });
});

describe('matchRecalls', () => {
  it('flags an exact model as likely', () => {
    const asset = makeAsset({ id: 'k', name: 'Kitchen kettle', brand: 'Acme', modelNumber: 'sk 2200' });
    const [match] = matchRecalls([asset], [kettle, fryer]);
    assert.equal(match?.confidence, 'likely');
    assert.equal(match?.recall.id, kettle.id);
  });

  it('flags brand plus kind as possible', () => {
    const asset = makeAsset({ id: 'f', name: 'Air fryer', brand: 'Zed', modelNumber: '' });
    const [match] = matchRecalls([asset], [kettle, fryer]);
    assert.equal(match?.confidence, 'possible');
    assert.equal(match?.recall.id, fryer.id);
  });

  it('does not flag a brand alone, or the same brand with a different kind of product', () => {
    const camera = makeAsset({ id: 'c', name: 'Mirrorless camera', brand: 'Zed', modelNumber: 'ZC1' });
    assert.deepEqual(matchRecalls([camera], [fryer]), []);
  });

  it('does not match short or letter-only models by themselves', () => {
    const asset = makeAsset({ id: 's', name: 'Thing', brand: 'Other', modelNumber: 'Spark' });
    assert.deepEqual(matchRecalls([asset], [kettle]), []);
  });

  it('leaves out dismissed pairs and items with no brand or model', () => {
    const asset = makeAsset({ id: 'k', name: 'Kitchen kettle', brand: 'Acme', modelNumber: 'SK-2200' });
    assert.deepEqual(matchRecalls([asset], [kettle], new Set([dismissKey('k', kettle.id)])), []);
    const bare = makeAsset({ id: 'b', name: 'Spark Kettle', brand: '', modelNumber: '' });
    assert.deepEqual(matchRecalls([bare], [kettle]), []);
  });
});

describe('refreshRecalls', () => {
  const savedAccc = {
    recalls: [
      {
        id: 'accc:saved',
        source: 'accc' as const,
        title: 'Saved ACCC notice',
        summary: 'Already on the phone',
        url: 'https://www.productsafety.gov.au/saved',
        date: '2026-01-01',
        products: [{ name: 'Lamp' }],
      },
    ],
    checkedAt: 1,
    sources: ['accc' as const],
  };

  async function savedDb() {
    const { db } = createTestDb();
    await db.execAsync('CREATE TABLE app_meta (key TEXT PRIMARY KEY, value TEXT)');
    await db.runAsync('INSERT INTO app_meta (key, value) VALUES (?, ?)', ['recalls:list', JSON.stringify(savedAccc)]);
    return db;
  }

  it('keeps the saved ACCC notices when that feed returns an error or times out', async () => {
    const blocked: FetchLike = (url) =>
      url.includes('saferproducts')
        ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(CPSC_JSON)) })
        : Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve('') });
    const outcome = await refreshRecalls(await savedDb(), '2026-10-24', 50, blocked);
    assert.equal(outcome.kind, 'updated');
    if (outcome.kind !== 'updated') return;
    assert.ok(outcome.saved.recalls.some((recall) => recall.id === 'accc:saved'));
    assert.deepEqual(outcome.missing, ['accc', 'opss']);

    const timedOut: FetchLike = (url) =>
      url.includes('saferproducts')
        ? Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(CPSC_JSON)) })
        : Promise.reject(new Error('The operation was aborted'));
    const again = await refreshRecalls(await savedDb(), '2026-10-24', 60, timedOut);
    assert.equal(again.kind, 'updated');
    if (again.kind !== 'updated') return;
    assert.ok(again.saved.recalls.some((recall) => recall.id === 'accc:saved'));
  });

  it('leaves the saved list untouched when every feed fails', async () => {
    const offline: FetchLike = () => Promise.reject(new Error('Network request failed'));
    const outcome = await refreshRecalls(await savedDb(), '2026-10-24', 70, offline);
    assert.equal(outcome.kind, 'offline');
    assert.equal(outcome.saved.recalls[0]?.id, 'accc:saved');
  });
});
