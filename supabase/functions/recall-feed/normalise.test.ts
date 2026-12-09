import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  combineWithPrevious,
  isoDay,
  mergeRecalls,
  parseAccc,
  parseCpsc,
  parseHealthCanada,
  parseNz,
  parseOecd,
  parseOpss,
  parseSafetyGateList,
  parseSafetyGateReport,
  yearsBack,
  type UnifiedRecall,
} from './normalise.ts';

const recall = (id: string, agency: UnifiedRecall['agency'], publishedAt: string): UnifiedRecall => ({
  id,
  agency,
  country: 'US',
  title: id,
  brand: '',
  model: '',
  hazard: '',
  remedy: '',
  publishedAt,
  url: '',
});

describe('isoDay', () => {
  it('reads ISO, RFC 822 and day-first dates', () => {
    assert.equal(isoDay('2026-03-04T00:00:00'), '2026-03-04');
    assert.equal(isoDay('Mon, 02 Mar 2026 12:00:00 +0000'), '2026-03-02');
    assert.equal(isoDay('02-12-2026'), '2026-12-02');
    assert.equal(isoDay('not a date'), '');
    assert.equal(isoDay(undefined), '');
  });

  it('computes a range start safely', () => {
    assert.equal(yearsBack('2028-02-29', 2), '2026-02-28');
  });
});

describe('parseCpsc', () => {
  it('reads brand, model, hazard and remedy, and skips malformed entries', () => {
    const [kettle, ...rest] = parseCpsc([
      {
        RecallNumber: '24-101',
        RecallDate: '2026-03-04T00:00:00',
        Title: 'Acme Recalls Spark Kettles',
        URL: 'https://www.cpsc.gov/Recalls/2024/acme',
        Manufacturers: [{ Name: 'Acme Co' }],
        Products: [{ Name: 'Spark Kettle', Model: 'SK-2200' }],
        Hazards: [{ Name: 'Burn hazard' }],
        Remedies: [{ Name: 'Refund' }],
      },
      { Title: 'No number' },
      null,
    ]);
    assert.equal(rest.length, 0);
    assert.deepEqual(kettle, {
      id: 'cpsc:24-101',
      agency: 'cpsc',
      country: 'US',
      title: 'Acme Recalls Spark Kettles',
      brand: 'Acme Co',
      model: 'SK-2200',
      hazard: 'Burn hazard',
      remedy: 'Refund',
      publishedAt: '2026-03-04',
      url: 'https://www.cpsc.gov/Recalls/2024/acme',
    });
  });

  it('survives non-array JSON', () => {
    assert.deepEqual(parseCpsc({ error: 'nope' }), []);
  });
});

describe('parseAccc', () => {
  it('decodes CDATA and entities, and leaves the hazard empty', () => {
    const [fryer] = parseAccc(`<rss><channel><item><title><![CDATA[Zed Air Fryer &amp; Oven]]></title>
      <link>https://www.productsafety.gov.au/recall/zed</link><description><![CDATA[<p>May <b>overheat</b>.</p>]]></description>
      <pubDate>Mon, 02 Mar 2026 00:00:00 +1100</pubDate><guid>zed-1</guid></item></channel></rss>`);
    assert.equal(fryer?.id, 'accc:zed-1');
    assert.equal(fryer?.country, 'AU');
    assert.equal(fryer?.title, 'Zed Air Fryer & Oven');
    assert.equal(fryer?.hazard, '');
    assert.equal(fryer?.publishedAt, '2026-03-01');
  });
});

describe('parseOpss', () => {
  it('reads GOV.UK search results and makes the link absolute', () => {
    const [ladder] = parseOpss({
      results: [
        {
          title: 'Product Recall: Moonlight Manor 5 Step Ladder (2611-0217)',
          description: 'A high risk of injuries.',
          link: '/product-safety-alerts-reports-recalls/ladder',
          public_timestamp: '2026-12-08T16:34:57Z',
        },
        { title: 'No link' },
      ],
    });
    assert.equal(ladder?.id, 'opss:/product-safety-alerts-reports-recalls/ladder');
    assert.equal(ladder?.url, 'https://www.gov.uk/product-safety-alerts-reports-recalls/ladder');
    assert.equal(ladder?.publishedAt, '2026-12-08');
    assert.equal(ladder?.country, 'GB');
  });
});

describe('parseHealthCanada', () => {
  const rows = [
    {
      NID: '83029',
      Title: 'PACEARTH Swing Seats recalled due to fall hazard ',
      URL: 'https://recalls-rappels.canada.ca/en/alert-recall/pacearth',
      Organization: 'Consumer product safety',
      Issue: 'Fall hazard',
      'Last updated': '2026-12-04',
    },
    { NID: '1', Title: 'Cheese recalled', Organization: 'CFIA', 'Last updated': '2026-12-04' },
    { NID: '2', Title: 'Old lamp recalled', Organization: 'Consumer product safety', 'Last updated': '2019-01-01' },
  ];

  it('keeps recent consumer product notices only', () => {
    const list = parseHealthCanada(rows, '2024-12-09');
    assert.equal(list.length, 1);
    assert.equal(list[0]?.id, 'healthcanada:83029');
    assert.equal(list[0]?.title, 'PACEARTH Swing Seats recalled due to fall hazard');
    assert.equal(list[0]?.hazard, 'Fall hazard');
    assert.equal(list[0]?.country, 'CA');
  });
});

describe('parseNz', () => {
  it('reads the recall cards', () => {
    const [chair] = parseNz(`<article class="recall"><a href="/recalls/ergolux-chair" class="recall__image-link">
      <header><time datetime="2026-12-08T00:00:00+13:00" class="recall__date">8 December 2026</time>
      <h1 class="recall__title">Ergolux Pro Max Chair &amp; Footrest</h1></header></a></article>`);
    assert.equal(chair?.id, 'nz:ergolux-chair');
    assert.equal(chair?.title, 'Ergolux Pro Max Chair & Footrest');
    assert.equal(chair?.publishedAt, '2026-12-08');
    assert.equal(chair?.url, 'https://www.productsafety.govt.nz/recalls/ergolux-chair');
  });
});

describe('Safety Gate', () => {
  const list = `<Safety-Gate>
    <weeklyReport><reference>Report-2026-47</reference><year>2026</year><week>47</week><URL>https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/detail/xml/2?language=en&amp;search=B,</URL></weeklyReport>
    <weeklyReport><reference>Report-2026-48</reference><year>2026</year><week>48</week><URL>https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/detail/xml/3?language=en&amp;search=C,</URL></weeklyReport>
    <weeklyReport><reference>Report-2005-01</reference><year>2005</year><week>1</week><URL>https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/detail/xml/1</URL></weeklyReport>
  </Safety-Gate>`;

  it('picks the newest reports whatever the list order', () => {
    assert.deepEqual(parseSafetyGateList(list, 2), [
      'https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/detail/xml/3?language=en&search=C',
      'https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/detail/xml/2?language=en&search=B',
    ]);
  });

  it('reads alerts with brand, model, hazard and measure', () => {
    const [helmet, ...rest] = parseSafetyGateReport(`<Safety-Gate>
      <notifications xmlns:xsi="x"><caseNumber>SR/02027/26</caseNumber><publicationDate>17-07-2026</publicationDate>
        <reference><![CDATA[https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/10099535]]></reference>
        <product><![CDATA[Motorcycle helmet]]></product><brand><![CDATA[Helmo Milano]]></brand><name><![CDATA[Puro Slider]]></name>
        <type_numberOfModel><![CDATA[PS-9]]></type_numberOfModel><riskType><![CDATA[Injuries]]></riskType>
        <danger><![CDATA[The helmet could slip off the head.]]></danger>
        <measures><![CDATA[Type of economic operator to whom the measure(s) were ordered: RetailerCategory of measure(s): Ban on the marketing of the productDate of entry into force: Unknown]]></measures>
      </notifications>
      <notifications><caseNumber>SR/1</caseNumber><brand><![CDATA[]]></brand><name><![CDATA[]]></name><product><![CDATA[]]></product></notifications>
    </Safety-Gate>`);
    assert.equal(rest.length, 0);
    assert.equal(helmet?.id, 'safetygate:SR/02027/26');
    assert.equal(helmet?.title, 'Helmo Milano Puro Slider (Motorcycle helmet)');
    assert.equal(helmet?.brand, 'Helmo Milano');
    assert.equal(helmet?.model, 'PS-9');
    assert.equal(helmet?.hazard, 'The helmet could slip off the head.');
    assert.equal(helmet?.remedy, 'Ban on the marketing of the product');
    assert.equal(helmet?.publishedAt, '2026-07-17');
    assert.equal(helmet?.country, 'EU');
  });
});

describe('parseOecd', () => {
  const results = [
    {
      languageId: 'EN',
      countryId: 'KR',
      id: 'K26/EP/1',
      'product.name': 'Classic Massage Gun',
      date: '2026-12-08',
      extUrl: 'http://www.safetykorea.kr/recall/1',
      tags: [{ value: 'battery' }, { value: 'fire' }, { value: 'injury' }, { value: 'Fire' }],
    },
    { languageId: 'FR', countryId: 'CA', id: '5', 'product.name': 'Jouet', date: '2026-12-07' },
    { languageId: 'EN', countryId: 'US', id: '9', 'product.name': 'Duplicate of CPSC', date: '2026-12-07' },
  ];

  it('keeps English rows of countries without their own feed, with hazards from the tags', () => {
    const list = parseOecd({ results }, new Set(['US']));
    assert.equal(list.length, 1);
    assert.equal(list[0]?.id, 'oecd:KR:K26/EP/1');
    assert.equal(list[0]?.hazard, 'fire, injury');
    assert.equal(list[0]?.country, 'KR');
  });
});

describe('merging', () => {
  it('orders newest first, drops repeats and trims', () => {
    const merged = mergeRecalls([[recall('a', 'cpsc', '2026-01-01'), recall('b', 'cpsc', '2026-03-01')], [recall('a', 'cpsc', '2020-01-01')]], 5);
    assert.deepEqual(merged.map((entry) => entry.id), ['b', 'a']);
    assert.equal(mergeRecalls([[recall('a', 'cpsc', '2026-01-01'), recall('b', 'cpsc', '2026-03-01')]], 1).length, 1);
  });

  it('keeps an agency that did not answer from the previous list', () => {
    const previous = [recall('old-accc', 'accc', '2026-01-01'), recall('old-cpsc', 'cpsc', '2026-01-02')];
    const merged = combineWithPrevious(previous, [recall('new-cpsc', 'cpsc', '2026-02-01')], ['cpsc'], 10);
    assert.deepEqual(merged.map((entry) => entry.id), ['new-cpsc', 'old-accc']);
  });
});
