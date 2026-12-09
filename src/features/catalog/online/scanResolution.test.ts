import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { emptyFormValues } from '@/features/assets/form/formValues';

import type { CatalogSheet } from './icecat';
import { parsePageFacts } from './pageFacts';
import { applyResolvedScan, resolveScan, scanFormParams } from './scanResolution';
import type { OnlineProduct } from './upcItemDb';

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
  it('does not turn a bare page title or a paragraph into a product', () => {
    const facts = parsePageFacts('<html><head><title>Home</title></head><body><p>Great for the kitchen.</p></body></html>');
    assert.equal(facts.name, undefined);
    assert.deepEqual(facts.specs, []);
    assert.deepEqual(facts.setupSteps, []);
  });
});
