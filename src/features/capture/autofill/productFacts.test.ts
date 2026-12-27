import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { PAGE_DETAILS_SCRIPT } from '@/features/catalog/online/pageScripts';

import { factFromSpec } from './itemFacts';
import { isListingPage, isSearchPage, productFacts } from './productFacts';

const URL_ = 'https://www.shop.com/p/fridge';

/** Runs the real page script over a stand-in page, then reads what it sent. */
function read(page: { title?: string; url?: string; meta?: Record<string, string>; ld?: unknown[] }) {
  const sent: string[] = [];
  const document = {
    title: page.title ?? '',
    baseURI: page.url ?? URL_,
    querySelector: () => null,
    querySelectorAll: (selector: string) => {
      if (selector.startsWith('script')) return (page.ld ?? []).map((node) => ({ textContent: JSON.stringify(node) }));
      const key = /"([^"]+)"/.exec(selector)?.[1] ?? '';
      const content = page.meta?.[key];
      return content ? [{ getAttribute: () => content }] : [];
    },
  };
  const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) } };
  new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, document, { href: page.url ?? URL_ });
  return productFacts(sent[0] ?? '');
}

const FRIDGE = {
  '@type': 'Product',
  name: 'LG Side by Side Fridge',
  brand: { name: 'LG' },
  mpn: 'GS-B635PL',
  sku: '558123',
  serialNumber: 'SHOULD-NOT-BE-USED-1',
  additionalProperty: [
    { name: 'Total capacity', value: 635, unitText: 'L' },
    { name: 'Rated power', value: '0.15 kW' },
    { name: 'Voltage', value: '220-240V' },
    { name: 'Energy rating', value: '4.5 stars' },
  ],
};

describe('productFacts', () => {
  it('reads the structured product', () => {
    assert.deepEqual(read({ title: 'LG Side by Side Fridge | Shop', ld: [{ '@graph': [FRIDGE] }] }), {
      source: URL_, brand: 'LG', modelNumber: 'GS-B635PL', capacity: '635 L', power: '150', voltage: '220-240 V', energyRating: '4.5 stars',
    });
  });

  it('never uses the shop name or a bare stock number', () => {
    const facts = read({ title: 'Side by Side Fridge | Shop', meta: { 'og:site_name': 'Shop' }, ld: [{ '@type': 'Product', name: 'Side by Side Fridge', sku: '558123' }] });
    assert.deepEqual(facts, { source: URL_ });
  });

  it('reads Amazon model and extracted storage over a title capacity', () => {
    const message = JSON.stringify({
      product: {
        url: 'https://www.amazon.com.au/dp/B07LG',
        title: 'LG G8 ThinQ 256GB Mobile Phone | Amazon AU',
        visible: [
          { name: 'Brand', value: 'LG' },
          { name: 'Model', value: 'G8 ThinQ' },
          { name: 'Model Series', value: 'G8' },
          { name: 'Storage', value: '128 GB' },
        ],
      },
    });
    const facts = productFacts(message);
    assert.equal(facts?.brand, 'LG');
    assert.equal(facts?.modelNumber, 'G8 ThinQ');
    assert.equal(facts?.storage, '128 GB');
    assert.notEqual(facts?.storage, '256 GB');
  });

  it('reads key-value spec rows for a home battery including kWh capacity and dimensions', () => {
    const facts = productFacts(
      JSON.stringify({
        product: {
          url: 'https://zelora.com.au/products/tesla-powerwall-3',
          title: 'Tesla Powerwall 3 Home Battery | Zelora AU',
          visible: [
            { name: 'Brand', value: 'Tesla' },
            { name: 'Model', value: 'Powerwall 3' },
            { name: 'Battery capacity', value: '13.5 kWh' },
            { name: 'Dimensions', value: '1105 x 193 x 190 mm' },
          ],
        },
      })
    );
    assert.equal(facts?.brand, 'Tesla');
    assert.equal(facts?.modelNumber, 'Powerwall 3');
    assert.equal(facts?.capacity, '13.5 kWh');
    assert.equal(facts?.dimensions, '1105 x 193 x 190 mm');
  });

  it('rejects a numeric retailer product id from The Good Guys as a model number', () => {
    const facts = read({
      title: 'Samsung Galaxy Z Fold8 Ultra 256GB Cream | The Good Guys',
      ld: [
        {
          '@type': 'Product',
          name: 'Samsung Galaxy Z Fold8 Ultra 256GB Cream',
          brand: { name: 'Samsung' },
          model: '11901374853',
        },
      ],
    });
    assert.equal(facts?.modelNumber, undefined);
    assert.equal(facts?.brand, 'Samsung');

    const visible = productFacts(
      JSON.stringify({
        product: {
          url: URL_,
          title: 'Samsung Galaxy Z Fold8 Ultra 256GB Cream | The Good Guys',
          visible: [{ name: 'Model', value: '11901374853' }],
        },
      })
    );
    assert.equal(visible?.modelNumber, undefined, 'an 11-digit retailer id is not a model');
  });

  it('never copies a visible SKU or barcode row into the model number', () => {
    const message = JSON.stringify({
      product: {
        url: URL_,
        title: 'Side by Side Fridge | Shop',
        visible: [
          { name: 'SKU', value: '795468' },
          { name: 'Barcode', value: '036000291452' },
        ],
      },
    });
    assert.equal(productFacts(message)?.modelNumber, undefined);
  });

  it('uses OpenGraph and the title when there is no structured product', () => {
    const facts = read({ meta: { 'og:title': 'Haier 450L Fridge', 'product:brand': 'Haier', 'product:mfr_part_no': 'HRF450' } });
    assert.deepEqual(facts, { source: URL_, brand: 'Haier', modelNumber: 'HRF450', capacity: '450 L' });
  });

  it('picks the product the page is about, or none', () => {
    const other = { '@type': 'Product', name: 'Samsung Washer', brand: 'Samsung', model: 'WW90' };
    assert.equal(read({ title: 'LG Side by Side Fridge', ld: [other, FRIDGE] })?.brand, 'LG');
    assert.equal(read({ title: 'Kitchen deals', ld: [other, FRIDGE] })?.modelNumber, undefined);
  });

  it('leaves conflicting figures blank', () => {
    const facts = read({ title: 'LG 635L Fridge', ld: [{ ...FRIDGE, name: 'LG 635L Fridge', additionalProperty: [{ name: 'Gross capacity', value: '635 L' }, { name: 'Net capacity', value: '600 L' }] }] });
    assert.equal(facts?.capacity, undefined);
  });

  it('does not take voltage from a title naming what an accessory fits, and reads a stated wattage', () => {
    assert.equal(read({ title: 'Battery for 18V Drill' })?.voltage, undefined);
    assert.equal(read({ title: 'Portable Charger 65W' })?.power, '65');
  });

  it('reads compact wattage and energy units from a title', () => {
    assert.equal(read({ title: 'Portable Inverter 1200W' })?.power, '1200');
    assert.equal(read({ title: 'Home Battery 13.5kWh' })?.capacity, '13.5 kWh');
    assert.equal(read({ title: 'Storage Unit 10kW 13.5kWh' })?.power, '10000');
  });

  it('ignores search results and messages that are not a page', () => {
    assert.equal(read({ title: 'LG fridge - Google Search', url: 'https://www.google.com/search?q=lg' }), null);
    assert.equal(isSearchPage('https://www.google.com.au/search?q=lg'), true);
    assert.equal(isSearchPage('https://store.google.com/product/pixel'), false);
    assert.equal(productFacts('not json'), null);
    assert.equal(productFacts('{"type":"pickMiss"}'), null);
  });

  it('keeps a full product URL with a trailing numeric model segment', () => {
    const url = 'https://www.shop.example.com/products/widget/12345?utm_source=news';
    const facts = productFacts(
      JSON.stringify({
        product: {
          url,
          title: 'Widget X1',
          visible: [{ name: 'Capacity', value: '13.5 kWh' }],
        },
      })
    );
    assert.equal(facts?.source, 'https://www.shop.example.com/products/widget/12345');
    assert.equal(facts?.capacity, '13.5 kWh');
    assert.equal(facts?.inferred?.includes('capacity'), false);
    assert.equal(isListingPage('https://www.shop.example.com/products/widget/12345'), false);
  });

  it('lowers capacity confidence on multi-product listing and category pages', () => {
    const category = productFacts(
      JSON.stringify({
        product: {
          url: 'https://www.shop.example.com/collections/energy',
          title: 'Energy Storage',
          visible: [{ name: 'Capacity', value: '13.5 kWh' }],
        },
      })
    );
    assert.equal(category?.capacity, '13.5 kWh');
    assert.ok(category?.inferred?.includes('capacity'));

    const multi = productFacts(
      JSON.stringify({
        product: {
          url: 'https://www.shop.example.com/p/list',
          title: 'Browse products',
          products: [
            { name: 'Unit One', specs: [{ name: 'Capacity', value: '10 L' }] },
            { name: 'Unit Two', specs: [{ name: 'Capacity', value: '20 L' }] },
          ],
          visible: [{ name: 'Capacity', value: '10 L' }],
        },
      })
    );
    assert.equal(multi?.capacity, '10 L');
    assert.ok(multi?.inferred?.includes('capacity'));
    assert.equal(isListingPage('https://www.shop.example.com/category/storage'), true);
  });
});

interface FakeNode {
  tagName: string;
  textContent: string;
  children: FakeNode[];
  nextElementSibling?: FakeNode;
  attrs: Record<string, string>;
  open?: boolean;
  __registaSpecsOpened?: boolean;
  getAttribute(name: string): string | null;
  click?: () => void;
}

function fakeNode(tagName: string, attrs: Record<string, string> = {}, children: FakeNode[] = [], text = ''): FakeNode {
  const node: FakeNode = {
    tagName: tagName.toUpperCase(),
    attrs,
    children,
    textContent: text || children.map((child) => child.textContent).join(' '),
    getAttribute: (name) => attrs[name] ?? null,
  };
  children.forEach((child, index) => {
    child.nextElementSibling = children[index + 1];
  });
  return node;
}

function specRow(name: string, value: string): FakeNode {
  return fakeNode('div', {}, [fakeNode('span', {}, [], name), fakeNode('span', {}, [], value)]);
}

function fakeDocument(title: string, url: string, roots: FakeNode[], meta: Record<string, string>) {
  const metas = Object.entries(meta).map(([key, value]) => fakeNode('meta', { property: key, name: key, content: value }));
  const matches = (node: FakeNode, selector: string) =>
    selector.split(',').some((raw) => {
      const part = raw.trim();
      if (part.startsWith('script')) return node.tagName === 'SCRIPT';
      const metaPart = /^meta\[(?:property|name)="([^"]+)"\]$/.exec(part);
      if (metaPart) return node.tagName === 'META' && (node.attrs.property === metaPart[1] || node.attrs.name === metaPart[1]);
      const attrPart = /^\[([a-z-]+)(?:="([^"]*)")?\]$/.exec(part);
      if (attrPart) return attrPart[1]! in node.attrs && (attrPart[2] === undefined || node.attrs[attrPart[1]!] === attrPart[2]);
      return node.tagName === part.toUpperCase();
    });
  const all = () => {
    const list: FakeNode[] = [];
    const visit = (node: FakeNode) => {
      list.push(node);
      node.children.forEach(visit);
    };
    roots.forEach(visit);
    return [...list, ...metas];
  };
  return {
    title,
    baseURI: url,
    querySelector: (selector: string) => all().find((node) => matches(node, selector)) ?? null,
    querySelectorAll: (selector: string) => all().filter((node) => matches(node, selector)),
  };
}

/** Runs the page script over a JB Hi-Fi style page, where the SPECS accordion sits after a long menu and opens on click. */
async function readJbHifi() {
  const url = 'https://www.jbhifi.com.au/products/samsung-galaxy-s25-ultra-256gb-titanium-black';
  // A shop's menu easily fills more than the old 6,000-node sweep limit before the product details start.
  const filler = Array.from({ length: 6500 }, (_, index) => fakeNode('span', {}, [], `Menu ${index}`));
  const modelRow = fakeNode('div', {}, [fakeNode('span', {}, [], 'MODEL:'), fakeNode('span', {}, [], 'SM-S938BZKAATS_11901334143')]);
  const skuRow = fakeNode('div', {}, [fakeNode('span', {}, [], 'SKU:'), fakeNode('span', {}, [], '795468')]);
  const specs = fakeNode('div', { class: 'specs-accordion' });
  const specsButton = fakeNode('button', { 'aria-expanded': 'false' }, [], 'SPECS');
  specsButton.click = () => {
    if (specsButton.attrs['aria-expanded'] === 'true') return;
    specsButton.attrs['aria-expanded'] = 'true';
    // Like a React accordion, the rows mount on the next tick after the tap.
    setTimeout(() => {
      specs.children.push(
        specRow('Colour', 'Titanium Black / Black'),
        specRow('Device screen size (inches)', '6.9'),
        specRow('Internal storage', '256GB'),
      );
    }, 20);
  };
  const title = 'Samsung Galaxy S25 Ultra 256GB (Titanium Black) | JB Hi-Fi';
  const document = fakeDocument(title, url, [...filler, modelRow, skuRow, specsButton, specs], {
    'og:title': title,
    'product:brand': 'Samsung',
    'og:site_name': 'JB Hi-Fi',
  });
  const sent: string[] = [];
  const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) } };
  new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, document, { href: url });
  const deadline = Date.now() + 2000;
  while (sent.length === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return productFacts(sent[0] ?? '');
}

it('a specification row counts only when it is about the whole product and has a unit', () => {
  assert.deepEqual(factFromSpec('Power (W)', '1800'), { power: '1800' });
  assert.deepEqual(factFromSpec('Power', '1800'), {});
  assert.deepEqual(factFromSpec('Power', '1850-2200 W'), {});
  assert.deepEqual(factFromSpec('Output power', '1000 W'), { power: '1000' });
  assert.deepEqual(factFromSpec('Freezer capacity', '100 L'), {});
  assert.deepEqual(factFromSpec('Voltage', '240V 50Hz'), { voltage: '240 V' });
  assert.deepEqual(factFromSpec('Energy class', 'A++'), { energyRating: 'A++' });
  assert.deepEqual(factFromSpec('Colour', 'Titanium Black / Black'), { colour: 'Titanium Black / Black' });
  assert.deepEqual(factFromSpec('Colour', 'N/A'), {});
  assert.deepEqual(factFromSpec('Device screen size (inches)', '6.9'), { screenSize: '6.9"' });
  assert.deepEqual(factFromSpec('Screen size', '6.9"'), { screenSize: '6.9"' });
  assert.deepEqual(factFromSpec('Screen size (cm)', '15.6'), {});
});

it('reads a Dick Smith style listing whose Specifications accordion is empty and whose copy is under Details', async () => {
  const url = 'https://www.dicksmith.com.au/da/buy/samsung-usb-c-to-usb-c-cable';
  const title = 'Samsung USB-C to USB-C Cable (1m) | Dick Smith';
  const copy =
    '45W PD/PPS fast charging. USB-C to USB-C cable. Compatible with Samsung Galaxy S / Z Fold / Z Flip and other USB-C / Type-C devices.';
  const specsPanel = fakeNode('div', { class: 'specs-accordion' });
  const specsButton = fakeNode('button', { 'aria-expanded': 'false' }, [], 'Specifications');
  specsButton.click = () => {
    if (specsButton.attrs['aria-expanded'] === 'true') return;
    // The listing's Specifications accordion opens but has no rows.
    specsButton.attrs['aria-expanded'] = 'true';
  };
  const detailsPanel = fakeNode('div');
  const detailsButton = fakeNode('button', { 'aria-expanded': 'false' }, [], 'Details');
  detailsButton.click = () => {
    if (detailsButton.attrs['aria-expanded'] === 'true') return;
    detailsButton.attrs['aria-expanded'] = 'true';
    setTimeout(() => {
      detailsPanel.children.push(fakeNode('p', {}, [], copy));
      detailsPanel.textContent = copy;
    }, 20);
  };
  const container = fakeNode('div', {}, [specsButton, specsPanel, detailsButton, detailsPanel]);
  const document = fakeDocument(title, url, [container], { 'og:title': title, 'og:site_name': 'Dick Smith' });
  const sent: string[] = [];
  const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) } };
  new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, document, { href: url });
  const deadline = Date.now() + 2000;
  while (sent.length === 0 && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  assert.deepEqual(productFacts(sent[0] ?? ''), {
    source: url,
    brand: 'Samsung',
    compatibleWith: 'Samsung Galaxy S / Z Fold / Z Flip and other USB-C / Type-C devices',
    power: '45',
    inferred: ['brand', 'compatibleWith'],
  });

  // Running the page script again on the same settled page does not post a second Details message.
  new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, document, { href: url });
  await new Promise((resolve) => setTimeout(resolve, 80));
  assert.equal(sent.length, 1);
});

it('takes colour and size only from explicit labels or data attributes, never from the title alone', async () => {
  const readAsync = async (page: ReturnType<typeof fakeDocument>, url: string) => {
    const sent: string[] = [];
    const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) } };
    new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, page, { href: url });
    const deadline = Date.now() + 1000;
    while (sent.length === 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 15));
    return productFacts(sent[0] ?? '');
  };
  const url = 'https://www.dicksmith.com.au/da/buy/usb-c-cable';
  const title = 'USB-C Cable | Dick Smith';

  const attributed = fakeNode('div', { 'data-color': 'Graphite', 'data-size': '1 m' }, [], 'Cable');
  const fromAttributes = await readAsync(fakeDocument(title, url, [attributed], { 'og:title': title }), url);
  assert.equal(fromAttributes?.colour, 'Graphite');
  assert.equal(fromAttributes?.size, '1 m');

  const labelled = await readAsync(
    fakeDocument(title, url, [], {
      'og:title': title,
      description: 'Colour: Titanium Black. Cable length: 1.5 m.',
    }),
    url
  );
  assert.equal(labelled?.colour, 'Titanium Black');
  assert.equal(labelled?.size, '1.5 m');
  assert.deepEqual(labelled?.inferred, ['colour', 'size']);

  const guessedOnly = await readAsync(
    fakeDocument('Samsung Galaxy S25 Ultra Clear Case | Dick Smith', url, [], {
      'og:title': 'Samsung Galaxy S25 Ultra Clear Case | Dick Smith',
      description: 'Crystal clear protection for your phone.',
    }),
    url
  );
  assert.equal(guessedOnly?.colour, undefined);
  assert.equal(guessedOnly?.size, undefined);
});

it('maps unit-based spec labels to capacity, storage, power, dimensions and weight', () => {
  assert.deepEqual(factFromSpec('Battery energy', '13.5 kWh'), { capacity: '13.5 kWh' });
  assert.deepEqual(factFromSpec('Usable energy', '500 Wh'), { capacity: '500 Wh' });
  assert.deepEqual(factFromSpec('Battery', '5 Ah'), { capacity: '5 Ah' });
  assert.deepEqual(factFromSpec('Storage', '1 TB'), { storage: '1 TB' });
  assert.deepEqual(factFromSpec('Capacity', '512 GB'), { storage: '512 GB' });
  assert.deepEqual(factFromSpec('Power output', '5 kW'), { power: '5000' });
  assert.deepEqual(factFromSpec('Dimensions', '420 x 280 x 160 mm'), { dimensions: '420 x 280 x 160 mm' });
  assert.deepEqual(factFromSpec('Product dimensions', '10 x 20 x 30 in'), { dimensions: '10 x 20 x 30 in' });
  assert.deepEqual(factFromSpec('Weight', '12.5 kg'), { weight: '12.5 kg' });
  assert.deepEqual(factFromSpec('Mass', '450 g'), { weight: '450 g' });
  assert.deepEqual(factFromSpec('Weight', '20 lb'), { weight: '20 lb' });
});

async function readSyntheticDom(url: string, title: string, roots: FakeNode[], meta: Record<string, string>) {
  const sent: string[] = [];
  const document = fakeDocument(title, url, roots, meta);
  const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) } };
  new Function('window', 'document', 'location', PAGE_DETAILS_SCRIPT)(window, document, { href: url });
  const deadline = Date.now() + 1000;
  while (sent.length === 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 15));
  return productFacts(sent[0] ?? '');
}

it('reads bulleted key:value specs, units and a heading model from a synthetic page', async () => {
  const url = 'https://www.example.test/p/power-unit';
  const title = 'Wireless Power Bank';
  const facts = await readSyntheticDom(
    url,
    title,
    [
      fakeNode('h1', {}, [], 'Wireless Power Bank X2'),
      fakeNode('ul', {}, [
        fakeNode('li', {}, [], 'Battery capacity: 13.5 kWh'),
        fakeNode('li', {}, [], 'Power output - 5 kW'),
        fakeNode('li', {}, [], 'Storage: 1 TB'),
        fakeNode('li', {}, [], 'Dimensions: 420 x 280 x 160 mm'),
        fakeNode('li', {}, [], 'Weight - 12.5 kg'),
      ]),
    ],
    { 'og:title': title }
  );
  assert.deepEqual(facts, {
    source: url,
    modelNumber: 'Wireless Power Bank X2',
    capacity: '13.5 kWh',
    storage: '1 TB',
    dimensions: '420 x 280 x 160 mm',
    weight: '12.5 kg',
    power: '5000',
  });
});

it('reads Model labels from bullet lines and ignores SKU or barcode headings', async () => {
  const url = 'https://www.example.test/p/device';
  const withModel = await readSyntheticDom(
    url,
    'Wireless Power Bank',
    [
      fakeNode('h1', {}, [], '036000291452'),
      fakeNode('li', {}, [], 'SKU: 795468'),
      fakeNode('li', {}, [], 'Barcode: 036000291452'),
      fakeNode('li', {}, [], 'Model - MD-100'),
    ],
    { 'og:title': 'Wireless Power Bank' }
  );
  assert.equal(withModel?.modelNumber, 'MD-100');

  const guarded = await readSyntheticDom(
    url,
    'Wireless Power Bank',
    [fakeNode('h1', {}, [], 'SKU 795468'), fakeNode('li', {}, [], 'SKU: 795468')],
    { 'og:title': 'Wireless Power Bank' }
  );
  assert.equal(guarded?.modelNumber, undefined);
});

it('reads bare compact energy and power units from rendered bullet items', async () => {
  const url = 'https://www.example.test/p/storage-unit';
  const facts = await readSyntheticDom(
    url,
    'Home Energy Unit',
    [
      fakeNode('ul', {}, [
        fakeNode('li', {}, [], '13.5kWh'),
        fakeNode('li', {}, [], '10kW'),
      ]),
    ],
    { 'og:title': 'Home Energy Unit' }
  );
  assert.equal(facts?.capacity, '13.5 kWh');
  assert.equal(facts?.power, '10000');
});

it('does not map annual or periodic energy consumption into capacity', () => {
  assert.deepEqual(factFromSpec('Energy consumption', '300 kWh/year'), {});
  assert.deepEqual(factFromSpec('Energy consumption', '300kWh/yr'), {});
  assert.deepEqual(factFromSpec('Annual energy consumption', '300 kWh/annum'), {});
  assert.deepEqual(factFromSpec('Energy consumption (kWh/year)', '300'), {});
  assert.deepEqual(factFromSpec('Capacity', '300 kWh/year'), {});
  assert.deepEqual(factFromSpec('Battery energy', '300 kWh'), { capacity: '300 kWh' });
});

it('keeps real capacity while ignoring annual energy consumption in bullets and prose', async () => {
  const url = 'https://www.example.test/p/energy-unit';
  const facts = await readSyntheticDom(
    url,
    'Home Energy Unit',
    [
      fakeNode('ul', {}, [
        fakeNode('li', {}, [], 'Energy consumption: 300 kWh/year'),
        fakeNode('li', {}, [], 'Battery capacity: 13.5kWh'),
      ]),
    ],
    { 'og:title': 'Home Energy Unit' }
  );
  assert.equal(facts?.capacity, '13.5 kWh');

  const onlyConsumption = await readSyntheticDom(
    url,
    'Home Energy Unit',
    [fakeNode('p', {}, [], 'Annual energy consumption 300kWh/yr')],
    { 'og:title': 'Home Energy Unit' }
  );
  assert.equal(onlyConsumption?.capacity, undefined);
});

it('falls back to headings and title model labels when structured model fields are absent', async () => {
  const url = 'https://www.example.test/p/unit';
  const heading = await readSyntheticDom(
    url,
    'Portable Unit',
    [fakeNode('h1', {}, [], 'Portable Unit X100')],
    { 'og:title': 'Portable Unit' }
  );
  assert.equal(heading?.modelNumber, 'Portable Unit X100');

  const titled = productFacts(
    JSON.stringify({ product: { url, title: 'Model Z200 Portable Unit', ogTitle: 'Model Z200 Portable Unit' } })
  );
  assert.equal(titled?.modelNumber, 'Z200 Portable Unit');
});

it('reads a JB Hi-Fi product page with a collapsed SPECS accordion below a long menu', async () => {
  assert.deepEqual(await readJbHifi(), {
    source: 'https://www.jbhifi.com.au/products/samsung-galaxy-s25-ultra-256gb-titanium-black',
    brand: 'Samsung',
    modelNumber: 'SM-S938BZKAATS_11901334143',
    colour: 'Titanium Black / Black',
    screenSize: '6.9"',
    storage: '256 GB',
  });
});