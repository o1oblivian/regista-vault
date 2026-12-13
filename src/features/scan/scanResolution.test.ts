import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';
import type { CatalogSheet } from '@/features/catalog/online/icecat';
import { parsePageFacts } from '@/features/catalog/online/pageFacts';
import type { OnlineProduct } from '@/features/catalog/online/upcItemDb';

import { SAMPLE_SHOE_CODE, SAMPLE_SHOE_LABEL } from './sampleLabel';
import { applyResolvedScan, scanFormParams } from './scanForm';
import { resolveScan } from './scanResolution';

const product = (overrides: Partial<OnlineProduct> = {}): OnlineProduct => ({
  id: '0194252098431',
  title: 'Ninja BlendBoss',
  brand: 'Ninja',
  model: 'DB351',
  categoryPath: 'Kitchen',
  ...overrides,
});

function network() {
  const calls: string[] = [];
  return {
    calls,
    lookupBarcode: async (code: string) => {
      calls.push(`lookup:${code}`);
      return null;
    },
    fetchPage: async (url: string) => {
      calls.push(`fetch:${url}`);
      return null;
    },
    lookupCatalog: async (query: { gtin?: string; brand?: string; model?: string }) => {
      calls.push(`catalog:${query.brand ?? ''}:${query.model ?? ''}:${query.gtin ?? ''}`);
      return null;
    },
  };
}

describe('resolveScan', () => {
  it('reads a labelled QR without calling the network, and does not invent a service interval', async () => {
    const deps = network();
    const scan = await resolveScan('Model: TS 55\nS/N: FT-1\nWeight: 4.5 kg\nSetup: Fit the rail\nSetup: Set the depth', deps);
    assert.deepEqual(deps.calls, []);
    const params = scanFormParams(scan);
    assert.equal(params.modelNumber, 'TS 55');
    assert.equal(params.serialNumber, 'FT-1');
    assert.equal(params.notes, '1. Fit the rail\n2. Set the depth');
    assert.equal(params.warrantyMonths, undefined);
    assert.equal(params.name, 'TS 55');
    const values = applyResolvedScan(emptyFormValues(), scan);
    assert.equal(values.maintenanceIntervalDays, '');
    assert.equal(values.modelNumber, 'TS 55');
    assert.equal(values.specs.some((row) => row.key === 'Weight' && row.value === '4.5 kg'), true);
    assert.equal(JSON.stringify(params).includes('LG'), false);
  });

  it('reads JSON specs and setup from the code itself', async () => {
    const raw = JSON.stringify({
      name: 'Track saw',
      brand: 'Festool',
      model: 'TS 55',
      specs: { Weight: '4.5 kg' },
      setup: ['Fit the rail', 'Set the depth'],
    });
    const deps = network();
    const scan = await resolveScan(raw, deps);
    assert.deepEqual(deps.calls, ['catalog:Festool:TS 55:']);
    assert.equal(scan.name, 'Track saw');
    assert.equal(scan.brand, 'Festool');
    assert.deepEqual(scan.specs, [{ key: 'Weight', value: '4.5 kg' }]);
    assert.match(scan.notes ?? '', /Fit the rail/);
  });

  it('fetches a URL QR and keeps only the structured fields', async () => {
    let fetched = 0;
    const html = `<html><head>
      <script type="application/ld+json">
        {"@type":"Product","name":"Festool TS 55","brand":{"name":"Festool"},"model":"576708",
         "additionalProperty":[{"name":"Weight","value":"4.5","unitText":"kg"}]}
      </script>
      <script type="application/ld+json">
        {"@type":"HowTo","name":"Assemble","step":[{"@type":"HowToStep","text":"Fit the rail"}]}
      </script>
      </head><body><p>Buy now. Free shipping on every order this week.</p></li></html>`;
    let lookedUp = 0;
    const scan = await resolveScan('https://example.com/manual', {
      lookupBarcode: async () => {
        lookedUp += 1;
        return null;
      },
      fetchPage: async () => {
        fetched += 1;
        return html;
      },
      lookupCatalog: async () => null,
    });
    assert.equal(fetched, 1);
    assert.equal(lookedUp, 0);
    assert.equal(scan.name, 'Festool TS 55');
    assert.equal(scan.brand, 'Festool');
    assert.equal(scan.modelNumber, '576708');
    assert.equal(scan.notes, 'Fit the rail');
    assert.equal(scan.specs.some((row) => row.key === 'Weight' && row.value === '4.5 kg'), true);
    assert.equal(scan.specs.some((row) => row.key === 'Source'), true);
    assert.equal(JSON.stringify(scan).includes('Free shipping'), false);
  });

  it('looks up a barcode and leaves the form blank when nothing matches', async () => {
    let fetched = 0;
    const found = await resolveScan('0194252098431', {
      lookupBarcode: async (code) => {
        assert.equal(code, '0194252098431');
        return product();
      },
      fetchPage: async () => {
        fetched += 1;
        return null;
      },
      lookupCatalog: async () => null,
    });
    assert.equal(fetched, 0);
    assert.equal(found.name, 'Ninja BlendBoss');
    assert.equal(found.brand, 'Ninja');
    assert.equal(found.modelNumber, 'DB351');
    assert.equal(found.serialNumber, undefined);
    assert.equal(found.warrantyMonths, 12);
    assert.equal(found.specs.some((row) => row.key === 'Barcode' && row.value === '0194252098431'), true);

    const missed = await resolveScan('012345678905', {
      lookupBarcode: async () => null,
      fetchPage: async () => {
        fetched += 1;
        return null;
      },
      lookupCatalog: async () => null,
    });
    assert.equal(fetched, 0);
    assert.equal(missed.name, undefined);
    assert.equal(missed.brand, undefined);
    assert.equal(missed.warrantyMonths, undefined);
    assert.equal(scanFormParams(missed).name, undefined);
    assert.equal(JSON.stringify(scanFormParams(missed)).includes('LG'), false);
    const values = applyResolvedScan(emptyFormValues(), missed);
    assert.equal(values.name, '');
    assert.equal(values.maintenanceIntervalDays, '');
  });

  it('still opens from a link when the page cannot be fetched', async () => {
    let lookedUp = 0;
    const scan = await resolveScan('https://example.com/manual', {
      lookupBarcode: async () => {
        lookedUp += 1;
        return null;
      },
      fetchPage: async () => null,
    });
    assert.equal(lookedUp, 0);
    assert.equal(scan.name, undefined);
    assert.equal(scan.specs.some((row) => row.key === 'Source' && row.value === 'https://example.com/manual'), true);
  });

  it('asks the barcode lookup and the page for a GS1 link', async () => {
    const calls: string[] = [];
    const scan = await resolveScan('https://id.example.com/01/0194252098431', {
      lookupBarcode: async (code) => {
        calls.push(code);
        return product({ title: 'Plain speaker', brand: 'Acme', model: '' });
      },
      fetchPage: async (url) => {
        calls.push(url);
        return '<html><meta property="product:brand" content="Ignored"><meta property="og:title" content="Ignored"></html>';
      },
      lookupCatalog: async () => null,
    });
    assert.deepEqual(calls, ['0194252098431', 'https://id.example.com/01/0194252098431']);
    assert.equal(scan.name, 'Plain speaker');
    assert.equal(scan.brand, 'Acme');
    assert.equal(scan.modelNumber, undefined);
    assert.equal(scan.warrantyMonths, undefined);
  });

  it('reads a Ninja registration QR as an appliance, without a query-string name, a fake spec, or a photo', async () => {
    const scan = await resolveScan('https://www.registeryourninja.com/reg?m=DB351&s=R13', {
      lookupBarcode: async () => null,
      fetchPage: async () =>
        '<html><head><meta property="og:title" content="Register your product"><meta property="og:image" content="https://cdn.example/logo.png"></head><body><p>Enter your serial to continue.</p></body></html>',
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, 'Ninja DB351');
    assert.equal(scan.brand, 'Ninja');
    assert.equal(scan.modelNumber, 'DB351');
    assert.equal(scan.serialNumber, 'R13');
    assert.equal(scan.category, 'appliances');
    assert.equal(scan.photo, undefined);
    assert.equal(scan.notes, undefined);
    assert.equal(scan.warrantyMonths, undefined);
    assert.deepEqual(
      scan.specs.map((row) => row.key),
      ['Source']
    );
    assert.equal(scan.specs.some((row) => row.key === 'm' || row.value.includes('utm_')), false);
    assert.equal(JSON.stringify(scan).includes('logo.png'), false);
    assert.equal(JSON.stringify(scan).includes('Enter your serial'), false);

    const values = applyResolvedScan({ ...emptyFormValues(), category: '', location: '' }, scan);
    assert.equal(values.name, 'Ninja DB351');
    assert.equal(values.category, 'appliances');
    assert.equal(values.photoUri, '');
    assert.equal(values.location, 'Kitchen');
    assert.equal(values.specs.some((row) => row.key === 'Source' && row.value.includes('registeryourninja.com')), true);
    assert.equal(values.specs.some((row) => row.key === 'm' || row.key === 's'), false);
  });

  it('fills a barcode from Open Icecat when the sheet has a name, photo, spec, and manual', async () => {
    const sheet: CatalogSheet = {
      name: 'Ninja BlendBoss',
      brand: 'Ninja',
      model: 'DB351',
      imageUrl: 'https://images.icecat.biz/img/high/blend.jpg',
      specs: [{ key: 'Capacity', value: '2.1 L' }],
      manualUrl: 'https://manuals.example/db351.pdf',
    };
    let asked = '';
    const scan = await resolveScan('0194252098431', {
      lookupBarcode: async () => null,
      fetchPage: async () => null,
      lookupCatalog: async (query) => {
        asked = query.gtin ?? '';
        return sheet;
      },
    });
    assert.equal(asked, '0194252098431');
    assert.equal(scan.name, 'Ninja BlendBoss');
    assert.equal(scan.brand, 'Ninja');
    assert.equal(scan.modelNumber, 'DB351');
    assert.equal(scan.serialNumber, undefined);
    assert.equal(scan.photo, sheet.imageUrl);
    assert.equal(scan.notes, undefined);
    assert.equal(scan.specs.some((row) => row.key === 'Capacity' && row.value === '2.1 L'), true);
    assert.equal(scan.specs.some((row) => row.key === 'Manual' && row.value === sheet.manualUrl), true);
    assert.equal(scan.specs.some((row) => row.key === 'Barcode'), true);
    const values = applyResolvedScan({ ...emptyFormValues(), category: '', location: '' }, scan);
    assert.equal(values.name, 'Ninja BlendBoss');
    assert.equal(values.photoUri, sheet.imageUrl);
  });

  it('keeps specs and setup empty when the catalog and the page have neither', async () => {
    const scan = await resolveScan('https://www.registeryourninja.com/reg?m=DB351&s=R13', {
      lookupBarcode: async () => null,
      fetchPage: async () => '<html><head><title>Register</title></head><body><p>Thanks for buying.</p></body></html>',
      lookupCatalog: async () => ({
        name: 'Ninja BlendBoss',
        brand: 'Ninja',
        model: 'DB351',
        imageUrl: 'https://images.icecat.biz/img/high/blend.jpg',
        specs: [],
      }),
    });
    assert.equal(scan.name, 'Ninja BlendBoss');
    assert.equal(scan.photo, 'https://images.icecat.biz/img/high/blend.jpg');
    assert.equal(scan.notes, undefined);
    assert.equal(scan.serialNumber, 'R13');
    assert.deepEqual(
      scan.specs.map((row) => row.key),
      ['Source']
    );
  });

  it('treats a model code as a model, then fills the product a search actually matches', async () => {
    let asked = '';
    const scan = await resolveScan('DB351SDANZ', {
      lookupBarcode: async () => null,
      fetchPage: async () => null,
      lookupCatalog: async () => null,
      searchProducts: async (query) => {
        asked = query;
        return [
          { id: '1', title: 'USB cable', brand: 'Generic', model: 'USB2', categoryPath: 'Electronics' },
          {
            id: '2',
            title: 'Ninja BlastBoss Personal Blender',
            brand: 'Ninja',
            model: 'DB351',
            categoryPath: 'Kitchen > Blenders',
            imageUrl: 'https://images.example.com/blast.jpg',
          },
        ];
      },
    });
    assert.equal(asked, 'DB351SDANZ');
    assert.equal(scan.name, 'Ninja BlastBoss Personal Blender');
    assert.equal(scan.brand, 'Ninja');
    assert.equal(scan.modelNumber, 'DB351SDANZ');
    assert.equal(scan.serialNumber, undefined);
    assert.equal(scan.category, 'appliances');
    assert.equal(scan.photo, 'https://images.example.com/blast.jpg');
    assert.equal(scan.warrantyMonths, 12);
    assert.equal(JSON.stringify(scan).includes('USB cable'), false);
  });

  it('reads a registration URL, a price, and a rating plate without using the URL as the name', async () => {
    const scan = await resolveScan(
      'https://www.registryourninja.com/?m=DB351SDANZ&s=R13X3099F3A4\nPrice: $199\n220-240V~ 50-60Hz 90W',
      {
        lookupBarcode: async () => null,
        fetchPage: async () => null,
        lookupCatalog: async () => null,
      }
    );
    assert.equal(scan.brand, 'Ninja');
    assert.equal(scan.modelNumber, 'DB351SDANZ');
    assert.equal(scan.serialNumber, 'R13X3099F3A4');
    assert.equal(scan.category, 'appliances');
    assert.equal(scan.price, '199');
    assert.equal(scan.name, 'Ninja DB351SDANZ');
    assert.equal(scan.photo, undefined);
    assert.equal(scan.specs.some((row) => row.key === 'Power' && row.value.includes('90W')), true);
    assert.equal(scan.name?.includes('http'), false);
  });

  it('reads a product page image and description, and keeps a catalog description on a barcode hit', async () => {
    const page = await resolveScan('https://shop.example.com/blender', {
      lookupBarcode: async () => null,
      fetchPage: async () =>
        `<script type="application/ld+json">{
          "@type":"Product",
          "name":"Ninja Blender",
          "brand":"Ninja",
          "sku":"BL610",
          "description":"A 1000 W blender.",
          "image":[
            {"@type":"ImageObject","url":"https://cdn.example/thumb.jpg","width":100},
            {"@type":"ImageObject","url":"https://cdn.example/high.jpg","width":1600}
          ]
        }</script>`,
      lookupCatalog: async () => null,
    });
    assert.equal(page.name, 'Ninja Blender');
    assert.equal(page.brand, 'Ninja');
    assert.equal(page.modelNumber, 'BL610');
    assert.equal(page.photo, 'https://cdn.example/high.jpg');
    assert.equal(page.specs.some((row) => row.key === 'Description' && row.value === 'A 1000 W blender'), true);

    const barcode = await resolveScan('0194252098431', {
      lookupBarcode: async () => product({ description: 'Blends ice and smoothies.', imageUrl: 'https://cdn.example/packshot.jpg' }),
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });
    assert.equal(barcode.photo, 'https://cdn.example/packshot.jpg');
    assert.equal(barcode.specs.some((row) => row.key === 'Description' && row.value === 'Blends ice and smoothies'), true);
    assert.equal(barcode.name, 'Ninja BlendBoss');
  });

  it('drops a retailer tail from the product name and keeps the page price and photo', async () => {
    const scan = await resolveScan('https://www.nordstrom.com/s/ysl-y', {
      lookupBarcode: async () => null,
      fetchPage: async () =>
        `<script type="application/ld+json">{
          "@type":"Product",
          "name":"Saint Laurent Y Eau de Parfum Intense at Nordstrom, Size 100ml",
          "brand":"Saint Laurent",
          "sku":"YEDP100",
          "offers":{"@type":"Offer","price":"195.00","priceCurrency":"AUD"},
          "image":"https://cdn.example/ysl.jpg"
        }</script>`,
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, 'Saint Laurent Y Eau de Parfum Intense');
    assert.equal(scan.brand, 'Saint Laurent');
    assert.equal(scan.modelNumber, 'YEDP100');
    assert.equal(scan.price, '195');
    assert.equal(scan.photo, 'https://cdn.example/ysl.jpg');
    assert.equal(scan.category, 'fragrance');
    assert.equal(scan.specs.some((row) => row.key === 'Size' && row.value === '100ml'), true);
    assert.equal(scan.name?.toLowerCase().includes('nordstrom'), false);
  });

  it('keeps a catalog title in whole words when the listing adds a size and a scent note', async () => {
    const title = 'Armani Beauty Stronger With You Absolutely Parfum with Rum & Cedarwood, Size: 3.4 FL Oz, Swy Absolu';
    const scan = await resolveScan('3614273336383', {
      lookupBarcode: async () => ({
        id: '3614273336383',
        title,
        brand: 'Armani Beauty',
        model: '260662',
        categoryPath: 'Beauty > Fragrance',
        description: 'Fragrance Family: Earthy & Woody. Scent Type: Warm Woods.',
      }),
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, 'Armani Beauty Stronger With You Absolutely Parfum with Rum & Cedarwood');
    assert.equal(scan.brand, 'Armani Beauty');
    assert.equal(scan.modelNumber, '260662');
    assert.equal(scan.serialNumber, undefined);
    assert.equal(scan.specs.find((row) => row.key === 'Size')?.value, '3.4 FL Oz');
    assert.equal(scan.specs.find((row) => row.key === 'Description')?.value, 'Fragrance Family: Earthy & Woody. Scent Type: Warm Woods');
    assert.equal(/\s\w$/.test(scan.name ?? ''), false, 'a name does not end on a single cut letter');
  });

  it('shows no entity codes and drops shop and search-engine text from a catalog listing', async () => {
    const scan = await resolveScan('3423478952910', {
      lookupBarcode: async () => ({
        id: '3423478952910',
        title: 'Dolce &amp; Gabbana Light Blue &ndash; Eau de Toilette | Perfume Online Shopping | Best Fragrances | The Fragrance Shop',
        brand: 'Dolce &amp; Gabbana',
        model: 'LB100',
        categoryPath: 'Beauty &gt; Fragrance',
        description: 'Women&#39;s fresh scent &ndash; citrus &amp; cedar.',
      }),
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, 'Dolce & Gabbana Light Blue – Eau de Toilette');
    assert.equal(scan.brand, 'Dolce & Gabbana');
    assert.equal(scan.specs.find((row) => row.key === 'Description')?.value, "Women's fresh scent – citrus & cedar");
    const shown = JSON.stringify(scan);
    assert.equal(/&(?:#x?[0-9a-f]+|[a-z]+);/i.test(shown), false, 'no entity code is left anywhere in the result');
    assert.equal(/online shopping|best fragrances|fragrance shop/i.test(shown), false, 'no shop text is left in the result');
  });

  it('reads an apostrophe in a page title, decodes its entities and drops its shipping banner', async () => {
    const scan = await resolveScan('https://shop.example/p/omni-9', {
      lookupBarcode: async () => null,
      fetchPage: async () =>
        `<html><head>
          <meta property="og:title" content="Saucony Men's Progrid Omni 9 &ndash; Running Shoes | Free Shipping &amp; Returns">
          <meta property="og:description" content="Cushioned &amp; light. Men&#39;s road shoe.">
        </head></html>`,
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, "Saucony Men's Progrid Omni 9 – Running Shoes");
    assert.equal(scan.specs.find((row) => row.key === 'Description')?.value, "Cushioned & light. Men's road shoe");
    assert.equal(/&(?:#x?[0-9a-f]+|[a-z]+);/i.test(JSON.stringify(scan)), false);
  });

  it('does not take a name from a title that is only shop text', async () => {
    const scan = await resolveScan('4006381333931', {
      lookupBarcode: async () => ({
        id: '4006381333931',
        title: 'Perfume Online Shopping | Best Fragrances',
        brand: '',
        model: 'XY123',
        categoryPath: '',
      }),
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });
    assert.equal(scan.name, 'XY123');
  });

  it('keeps the label name, model and batch when the barcode listing is for a different product', async () => {
    const scan = await resolveScan(
      SAMPLE_SHOE_CODE,
      {
        lookupBarcode: async () => ({
          id: SAMPLE_SHOE_CODE,
          title: 'Armani Beauty Stronger With You Absolutely Parfum',
          brand: 'Armani Beauty',
          model: '260662',
          categoryPath: 'Beauty > Fragrance',
          imageUrl: 'https://img.example/perfume.jpg',
        }),
        fetchPage: async () => null,
        lookupCatalog: async () => null,
      },
      SAMPLE_SHOE_LABEL
    );
    assert.equal(scan.name, 'Progrid Omni 9');
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.serialNumber, 'PO84700637748');
    assert.notEqual(scan.brand, 'Armani Beauty');
    assert.equal(scan.photo, undefined, 'a photo of the other product is not used');
    assert.equal(scan.category === 'fragrance', false);
    assert.equal(scan.specs.some((row) => row.key === 'Barcode' && row.value === SAMPLE_SHOE_CODE), true);
  });

  it('still takes the catalog title when it is the same product as the label', async () => {
    const scan = await resolveScan(
      SAMPLE_SHOE_CODE,
      {
        lookupBarcode: async () => ({
          id: SAMPLE_SHOE_CODE,
          title: 'Saucony Men&#39;s Progrid Omni 9 Running Shoe &ndash; Torte',
          brand: 'Saucony',
          model: 'S10183-1003',
          categoryPath: 'Shoes',
        }),
        fetchPage: async () => null,
        lookupCatalog: async () => null,
      },
      SAMPLE_SHOE_LABEL
    );
    assert.equal(scan.name?.startsWith("Saucony Men's Progrid Omni 9"), true);
    assert.equal(scan.brand, 'Saucony');
    assert.equal(scan.modelNumber, 'S101835-1003');
    assert.equal(scan.serialNumber, 'PO84700637748');
  });

  describe('what the catalogs said about the code', () => {
    const offline = (reason: string) => Object.assign(new Error(reason), { reason });
    const shelf = (lookupBarcode: (code: string) => Promise<OnlineProduct | null>) => ({
      lookupBarcode,
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });

    it('reports found when a catalog lists the code', async () => {
      const scan = await resolveScan('0194252098431', shelf(async () => product()));
      assert.deepEqual(scan.lookup, { code: '0194252098431', status: 'found' });
    });

    it('reports not-found when the catalogs answered and none lists the code', async () => {
      const scan = await resolveScan('195022042784', shelf(async () => null));
      assert.deepEqual(scan.lookup, { code: '195022042784', status: 'not-found' });
    });

    it('reports busy, not not-found, when the free catalog’s allowance is used up', async () => {
      const scan = await resolveScan(
        '9321001160571',
        shelf(async () => {
          throw offline('rate_limited');
        })
      );
      assert.deepEqual(scan.lookup, { code: '9321001160571', status: 'busy' });
      assert.equal(scan.name, undefined);
    });

    it('reports unreachable when the catalogs could not be asked at all', async () => {
      for (const reason of ['offline', 'timeout', 'unavailable']) {
        const scan = await resolveScan(
          '9321001160571',
          shelf(async () => {
            throw offline(reason);
          })
        );
        assert.deepEqual(scan.lookup, { code: '9321001160571', status: 'unreachable' }, reason);
      }
    });

    it('still reads the label when the catalog cannot be asked, and reports both', async () => {
      const scan = await resolveScan(
        SAMPLE_SHOE_CODE,
        shelf(async () => {
          throw offline('offline');
        }),
        SAMPLE_SHOE_LABEL
      );
      assert.equal(scan.lookup?.status, 'unreachable');
      assert.equal(scan.name, 'Progrid Omni 9');
      assert.equal(scan.modelNumber, 'S101835-1003');
      assert.equal(scan.serialNumber, 'PO84700637748');
    });

    it('searches by the name read from the label when the barcode is unknown, and takes a matching listing', async () => {
      const queries: string[] = [];
      const scan = await resolveScan(
        SAMPLE_SHOE_CODE,
        {
          ...shelf(async () => null),
          searchProducts: async (query) => {
            queries.push(query);
            return [
              product({
                id: 'x1',
                title: 'Saucony Men&#39;s Progrid Omni 9 Running Shoe &ndash; Torte',
                brand: 'Saucony',
                model: 'S101835-1003',
                categoryPath: 'Shoes',
              }),
            ];
          },
        },
        SAMPLE_SHOE_LABEL
      );
      assert.ok(queries.length > 0, 'a search by the label was tried after the barcode missed');
      assert.ok(queries.some((query) => /S101835-1003/i.test(query)), queries.join(' | '));
      assert.equal(scan.brand, 'Saucony');
      assert.equal(scan.name?.startsWith("Saucony Men's Progrid Omni 9"), true);
      assert.equal(scan.lookup?.status, 'not-found', 'the barcode itself was still not listed');
    });

    it('does not take a search result for a different product', async () => {
      const scan = await resolveScan(
        SAMPLE_SHOE_CODE,
        {
          ...shelf(async () => null),
          searchProducts: async () => [product({ id: 'x2', title: 'Ninja BlendBoss Blender', brand: 'Ninja', model: 'DB351' })],
        },
        SAMPLE_SHOE_LABEL
      );
      assert.equal(scan.name, 'Progrid Omni 9');
      assert.notEqual(scan.brand, 'Ninja');
    });

    it('does not use a bare code as the Name', async () => {
      const scan = await resolveScan('X0018ZC68F', shelf(async () => null), 'X0018ZC68F');
      assert.equal(scan.name, undefined);
      assert.equal(scanFormParams(scan).name, undefined);
    });

    it('uses the product name from the label and not the street address', async () => {
      const scan = await resolveScan(
        '0194252098431',
        shelf(async () => null),
        ['Ninja BlendBoss', 'DB351SDANZ', 'S/N R13X3099F3A4', '45 Clarence St, Sydney NSW 2000'].join('\n')
      );
      assert.equal(scan.name, 'Ninja BlendBoss');
      assert.equal(scan.modelNumber, 'DB351SDANZ');
      assert.equal(scan.serialNumber, 'R13X3099F3A4');
      assert.equal(/clarence|sydney|2000/i.test(scan.name ?? ''), false);
    });

    it('gives no lookup status for a QR that is not a product code', async () => {
      const scan = await resolveScan('Model: TS 55\nS/N: FT-1', network());
      assert.equal(scan.lookup, undefined);
    });
  });

  it('keeps a typed name and price, replaces a model-code name, and drops a stale lookup photo', () => {
    const scan = {
      name: 'Ninja BlastBoss',
      brand: 'Ninja',
      modelNumber: 'DB351SDANZ',
      category: 'appliances' as const,
      price: '249',
      photo: 'https://images.example.com/new.jpg',
      specs: [],
    };
    const typed = applyResolvedScan(
      { ...emptyFormValues(), name: 'My blender', purchasePrice: '180', photoUri: 'file:///mine.jpg', category: '', location: '' },
      scan
    );
    assert.equal(typed.name, 'My blender');
    assert.equal(typed.purchasePrice, '180');
    assert.equal(typed.photoUri, 'file:///mine.jpg');
    assert.equal(typed.brand, 'Ninja');

    const seeded = applyResolvedScan(
      { ...emptyFormValues(), name: 'DB351SDANZ', photoUri: 'https://images.example.com/old.jpg', category: '', location: '' },
      { ...scan, photo: undefined }
    );
    assert.equal(seeded.name, 'Ninja BlastBoss');
    assert.equal(seeded.purchasePrice, '249');
    assert.equal(seeded.photoUri, '');
    assert.equal(seeded.category, 'appliances');
  });
});

describe('parsePageFacts', () => {
  it('keeps an apostrophe inside a double-quoted meta value, whichever order the attributes come in', () => {
    const facts = parsePageFacts(
      `<meta content="Saucony Men's Progrid Omni 9" property="og:title">` +
        `<meta name="og:description" content='Say "hi" &amp; go &ndash; Men&#39;s'>`
    );
    assert.equal(facts.name, "Saucony Men's Progrid Omni 9");
    assert.equal(facts.description, 'Say "hi" & go – Men\'s');
  });

  it('does not turn a bare page title or a paragraph into a product', () => {
    const facts = parsePageFacts('<html><head><title>Home</title></head><body><p>Great for the kitchen.</p></body></html>');
    assert.equal(facts.name, undefined);
    assert.deepEqual(facts.specs, []);
    assert.deepEqual(facts.setupSteps, []);
  });
});

describe('details read from the label reach the category fields', () => {
  const none = { lookupBarcode: async () => null, fetchPage: async () => null, lookupCatalog: async () => null };
  const PHONE_BOX = ['Apple iPhone 16 Pro Max', 'Model A3295', 'IMEI 49 015420 323751 8', 'S/N F2LXK1V9QH', '256GB', 'Colour: Natural Titanium'].join('\n');

  it('adds the IMEI, storage and colour as specs, and keeps the S/N in the serial field', async () => {
    const scan = await resolveScan('0194253397441', none, PHONE_BOX);
    const spec = (key: string) => scan.specs.find((row) => row.key === key)?.value;
    assert.equal(spec('IMEI'), '490154203237518');
    assert.equal(spec('Storage'), '256 GB');
    assert.equal(spec('Colour'), 'Natural Titanium');
    assert.equal(scan.serialNumber, 'F2LXK1V9QH');
  });

  it('fills the form rows beside what the person already typed', async () => {
    const scan = await resolveScan('0194253397441', none, PHONE_BOX);
    const base = { ...emptyFormValues(), category: 'electronics' as const, specs: [{ id: 's1', key: 'Colour', value: 'Black' }] };
    const form = applyResolvedScan(base, scan);
    const value = (key: string) => form.specs.find((row) => row.key === key)?.value;
    assert.equal(value('IMEI'), '490154203237518');
    assert.equal(value('Colour'), 'Black', 'a typed colour is kept');
  });

  it('uses the IMEI as the serial only when the label has no serial', async () => {
    const scan = await resolveScan('0194253397441', none, 'Model A3295\nIMEI 49 015420 323751 8');
    assert.equal(scan.serialNumber, '490154203237518');
    assert.equal(scan.specs.find((row) => row.key === 'IMEI')?.value, '490154203237518');
  });
});

describe('a GS1 Digital Link on the pack', () => {
  it('puts its serial in the Serial field and its lot in the Batch spec, and still looks the product up', async () => {
    const looked: string[] = [];
    const scan = await resolveScan('https://id.example.com/01/09506000134352/10/LOT-42B/21/SN12345', {
      lookupBarcode: async (code: string) => {
        looked.push(code);
        return null;
      },
      fetchPage: async () => null,
      lookupCatalog: async () => null,
    });
    assert.deepEqual(looked, ['09506000134352']);
    assert.equal(scan.serialNumber, 'SN12345');
    assert.equal(scan.specs.find((row) => row.key === 'Batch / PO')?.value, 'LOT-42B');
  });
});
