import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { inferSpec } from '@/features/catalog/logic/specHeuristics';
import { ASSET_CATEGORIES, type AssetCategory } from '@/types/asset';

import {
  CATALOG_TIMEOUT_MS,
  CatalogSearchError,
  PRODUCT_TYPE_RULES,
  amazonSuggestUrl,
  buildCatalogResults,
  commonsImagesUrl,
  correctSpelling,
  createClientCatalogSearch,
  createClientPhotoSearch,
  dedupeCatalogProducts,
  duckDuckGoImagesUrl,
  duckDuckGoPageUrl,
  findProductPhoto,
  googleSuggestUrl,
  googleWebSuggestUrl,
  imageSize,
  inferCatalogCategory,
  isProductName,
  openProductsSearchUrl,
  parseCommonsImages,
  parseDuckDuckGoImages,
  parseDuckDuckGoToken,
  parseOpenProducts,
  parsePagePhotos,
  parseSuggestions,
  photoFor,
  productPhotoQuery,
  rankSuggestions,
  searchProductCatalog,
  titleIsAbout,
  titleMatches,
  verifyPhotoUrl,
  wikipediaPhotosUrl,
  type CatalogProduct,
} from './productCatalogSearch';

function reply(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

/** Answers each endpoint the way the live services do. */
function liveFetch(answers: { google?: unknown; googleWeb?: unknown; amazon?: unknown; catalog?: unknown; pages?: unknown }) {
  const calls: { url: string; headers?: Record<string, string> }[] = [];
  const fetchImpl = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, headers: init?.headers });
    // The shopping feed asks for `ds=sh`; the everyday feed, which corrects spelling, does not.
    if (url.includes('suggestqueries.google.com') && !url.includes('ds=sh')) return reply(answers.googleWeb ?? ['q', []]);
    if (url.includes('suggestqueries.google.com')) return reply(answers.google ?? ['q', []]);
    if (url.includes('completion.amazon.com')) return reply(answers.amazon ?? { suggestions: [] });
    if (url.includes('wikipedia.org')) return reply(answers.pages ?? { batchcomplete: '' });
    return reply(answers.catalog ?? { products: [] });
  };
  return { fetchImpl, calls };
}

/** What Wikipedia returns for `generator=search&prop=pageimages`: pages keyed by id, `index` is the search rank. */
const pages = (...entries: { title: string; image?: string }[]) => ({
  batchcomplete: '',
  query: {
    pages: Object.fromEntries(
      entries.map((entry, index) => [
        String(1000 + index),
        { pageid: 1000 + index, title: entry.title, index: index + 1, ...(entry.image ? { thumbnail: { source: entry.image, width: 480, height: 320 } } : {}) },
      ])
    ),
  },
});

const amazon = (...values: string[]) => ({ suggestions: values.map((value) => ({ value })) });

describe('endpoints', () => {
  it('calls the live sources with no key', () => {
    assert.match(googleSuggestUrl('lg tv'), /^https:\/\/suggestqueries\.google\.com\/complete\/search\?client=firefox&.*q=lg%20tv$/);
    assert.match(amazonSuggestUrl('lg tv'), /^https:\/\/completion\.amazon\.com\/.*prefix=lg%20tv$/);
    assert.match(openProductsSearchUrl('lg tv'), /^https:\/\/world\.openproductsfacts\.org\/cgi\/search\.pl\?search_terms=lg%20tv&.*json=1/);
    assert.match(wikipediaPhotosUrl('lg tv'), /^https:\/\/en\.wikipedia\.org\/w\/api\.php\?.*gsrsearch=lg%20tv&.*prop=pageimages.*origin=\*$/);
    assert.match(googleWebSuggestUrl('goodwee inverter'), /^https:\/\/suggestqueries\.google\.com\/complete\/search\?client=firefox&hl=en&q=goodwee%20inverter$/);
    assert.doesNotMatch(googleWebSuggestUrl('x'), /ds=sh/);
    for (const url of [googleSuggestUrl('x'), googleWebSuggestUrl('x'), amazonSuggestUrl('x'), openProductsSearchUrl('x'), wikipediaPhotosUrl('x')]) {
      assert.doesNotMatch(url, /key|token|secret/i);
    }
  });

  it('gives every endpoint five seconds', () => {
    assert.equal(CATALOG_TIMEOUT_MS, 5000);
  });
});

describe('parseSuggestions', () => {
  it('reads the Firefox array and the Amazon object', () => {
    assert.deepEqual(parseSuggestions(['iphone', ['iphone 17', 'iphone 16'], [], {}]), ['iphone 17', 'iphone 16']);
    assert.deepEqual(parseSuggestions(amazon('iphone 17', 'iphone 16')), ['iphone 17', 'iphone 16']);
  });

  it('treats anything else as no suggestions', () => {
    for (const body of [null, undefined, 'text', 42, {}, [], ['q'], ['q', 'not a list'], { suggestions: 'no' }]) {
      assert.deepEqual(parseSuggestions(body), []);
    }
  });
});

describe('isProductName', () => {
  it('drops prices, reviews, comparisons, log-ins, support and questions', () => {
    for (const name of [
      'iphone 17 price',
      'iphone 17 pro max review',
      'iphone 17 vs iphone 16',
      'apple id login',
      'lg television support',
      'lg television manual',
      'lg television repairs near me',
      'lg television how to turn off subtitles',
      'iphone 17 release date',
      'iphone 17 for sale',
      'is the iphone 17 waterproof',
      'iphone 17 not working',
    ]) {
      assert.equal(isProductName(name, 'iphone'), false, name);
    }
  });

  it('keeps current model names, whatever the brand', () => {
    for (const name of ['iphone 17 pro max', 'galaxy s26 ultra', 'wh-1000xm6', 'dyson v15 detect', '55 inch oled tv', 'bosch drill driver']) {
      assert.equal(isProductName(name, name.split(' ')[0] ?? ''), true, name);
    }
  });

  it('drops accessories unless the person typed an accessory word', () => {
    assert.equal(isProductName('iphone 17 pro max case', 'iphone'), false);
    assert.equal(isProductName('lg television remote control', 'lg television'), false);
    assert.equal(isProductName('bosch drill bit set', 'bosch drill'), false);
    assert.equal(isProductName('iphone 17 case', 'iphone case'), true);
    assert.equal(isProductName('kitchenaid stand mixer', 'kitchenaid'), true);
  });

  it('drops an accessory wherever its noun sits, but keeps battery tools and accessories the person typed', () => {
    for (const name of ['iphone 17 pro max magnetic case clear', 'iphone 17 privacy screen protector 2 pack', 'watch strap leather band', 'tv wall bracket 55 inch']) {
      assert.equal(isProductName(name, 'iphone'), false, name);
    }
    assert.equal(isProductName('makita 18v battery drill', 'makita'), true);
    assert.equal(isProductName('apple watch with charging case', 'apple watch case'), true);
  });

  it('drops buying states that are not a model', () => {
    assert.equal(isProductName('iphone 17 pro max unlocked', 'iphone'), false);
    assert.equal(isProductName('iphone 17 sim free', 'iphone'), false);
  });

  it('drops the glued duplicates a feed sometimes returns', () => {
    assert.equal(isProductName('lg television chassislg television chassis', 'lg television'), false);
  });

  it('accepts a question word the person typed themselves', () => {
    assert.equal(isProductName('can opener electric', 'can opener'), true);
  });

  it('drops installation services and dongles, which are not the product', () => {
    assert.equal(isProductName('goodwe battery installation', 'goodwe battery'), false);
    assert.equal(isProductName('goodwe solar installers', 'goodwe'), false);
    assert.equal(isProductName('goodwe inverter wifi dongle', 'goodwe inverter'), false);
    assert.equal(isProductName('goodwe hybrid inverter', 'goodwe inverter'), true);
  });
});

describe('correctSpelling', () => {
  it('fixes a misspelt word from a suggestion of the same words', () => {
    assert.equal(correctSpelling('goodwee inverter', 'goodwe inverter'), 'goodwe inverter');
    assert.equal(correctSpelling('Samsng fridge', 'samsung fridge'), 'samsung fridge');
    assert.equal(correctSpelling('dyson v15 detect', 'dyson v15 detect'), null, 'nothing to fix');
  });

  it('fixes an earlier word while the last one is still being typed', () => {
    assert.equal(correctSpelling('goodwee inv', 'goodwe inverter'), 'goodwe inv');
  });

  it('does not turn the search into a different one', () => {
    assert.equal(correctSpelling('goodwee inverter', 'good weekend quiz'), null, 'different word count');
    assert.equal(correctSpelling('iphone case', 'ipad cable'), null, 'too far from what was typed');
    assert.equal(correctSpelling('wh-1000xm5', 'wh-1000xm6'), null, 'model codes are exact');
    assert.equal(correctSpelling('lg tv', 'lg tx'), null, 'short words are exact');
  });
});

describe('inferCatalogCategory', () => {
  it('reads the kind of product from the title', () => {
    assert.deepEqual(inferCatalogCategory('lg television 55 inch'), { category: 'appliances', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('55 inch oled tv'), { category: 'appliances', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('cordless stick vacuum'), { category: 'appliances', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('brushless drill driver'), { category: 'machinery', warrantyMonths: 36 });
    assert.deepEqual(inferCatalogCategory('wireless headphones'), { category: 'audio', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('mirrorless camera body'), { category: 'cameras', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('hair dryer'), { category: 'appliances', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('goodwe hybrid inverter'), { category: 'appliances', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('goodwe solar battery'), { category: 'garden', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('honda inverter generator'), { category: 'garden', warrantyMonths: 24 });
    assert.deepEqual(inferCatalogCategory('casio solar watch'), { category: 'watches', warrantyMonths: 24 });
  });

  it('files cases, chargers, cables, belts and wallets under Accessories, not the thing they go with', () => {
    for (const title of ['iphone 16 pro silicone case', 'usb c charger 65w', 'braided usb cable', 'leather belt', 'slim card wallet', 'laptop sleeve 14 inch']) {
      assert.equal(inferCatalogCategory(title)?.category, 'accessories', title);
    }
  });

  it('keeps laptops and monitors under Tech, and phones and tablets under Electronics', () => {
    assert.equal(inferCatalogCategory('macbook air laptop')?.category, 'tech');
    assert.equal(inferCatalogCategory('27 inch monitor')?.category, 'tech');
    assert.equal(inferCatalogCategory('ipad tablet')?.category, 'electronics');
    assert.equal(inferCatalogCategory('samsung smartwatch')?.category, 'electronics');
    assert.equal(inferCatalogCategory('apple tv 4k')?.category, 'electronics');
    assert.equal(inferCatalogCategory('fire tv stick')?.category, 'electronics');
    assert.equal(inferCatalogCategory('lg oled tv')?.category, 'appliances');
  });

  it('reads any word ending in "phone" as a phone, and headphones as audio', () => {
    assert.equal(inferCatalogCategory('iphone 17')?.category, 'electronics');
    assert.equal(inferCatalogCategory('android smartphones')?.category, 'electronics');
    assert.equal(inferCatalogCategory('studio headphones')?.category, 'audio');
  });

  it('says nothing for a bare model name', () => {
    assert.equal(inferCatalogCategory('wh-1000xm6'), null);
    assert.equal(inferCatalogCategory(''), null);
  });

  it('uses real Regista categories and the same usual warranty as the Add form', () => {
    for (const rule of PRODUCT_TYPE_RULES) {
      assert.ok(ASSET_CATEGORIES.includes(rule.category as AssetCategory), rule.category);
      const usual = inferSpec('zzqx unit', rule.category as AssetCategory).spec.warrantyMonths;
      assert.equal(rule.warrantyMonths, usual, `${rule.category} warranty`);
    }
  });
});

describe('parseOpenProducts', () => {
  const body = {
    products: [
      { code: '0190199222984', product_name: 'iPhone 11', brands: 'Apple Inc.', categories: 'Mobile Phones, iPhone smartphones', image_front_url: 'https://images.example.com/a.jpg' },
      { code: '1', product_name: '', brands: 'Apple' },
      { code: '2', product_name: 'Cover for iPhone 11', brands: 'Acme', categories: 'Phone cases' },
      { code: '3', product_name: 'Oat milk', brands: 'Acme', categories: 'Drinks' },
    ],
  };

  it('keeps a barcode, a brand without its legal suffix, a photo, and the inferred category', () => {
    const [phone, ...rest] = parseOpenProducts(body, 'iphone');
    assert.equal(rest.length, 0);
    assert.equal(phone?.id, '0190199222984');
    assert.equal(phone?.title, 'iPhone 11');
    assert.equal(phone?.brand, 'Apple');
    assert.equal(phone?.imageUrl, 'https://images.example.com/a.jpg');
    assert.equal(phone?.category, 'electronics');
    assert.equal(phone?.warrantyMonths, 12);
  });

  it('is an empty list for an empty or malformed answer', () => {
    assert.deepEqual(parseOpenProducts({ count: 0, products: [] }, 'x'), []);
    assert.deepEqual(parseOpenProducts(null, 'x'), []);
  });
});

describe('rankSuggestions', () => {
  it('puts names that both feeds offer first and drops noise and echoes', () => {
    const ranked = rankSuggestions(
      [
        ['iphone', 'iphone 17', 'iphone 17 price', 'iphone 16', 'iphone 15 case'],
        ['iphone 17 pro max', 'iphone 16', 'iphone support', 'iphone 17'],
      ],
      'iphone'
    );
    assert.deepEqual(ranked.slice(0, 2).sort(), ['iphone 16', 'iphone 17']);
    assert.ok(ranked.includes('iphone 17 pro max'));
    assert.ok(!ranked.some((name) => /price|support|case/.test(name)));
    assert.ok(!ranked.includes('iphone'));
  });

  it('keeps corrected suggestions for a mistyped query', () => {
    assert.deepEqual(rankSuggestions([['iphone 17']], 'iphne'), ['iphone 17']);
  });

  it('keeps what continues the typed words, not names that merely contain them', () => {
    const ranked = rankSuggestions(
      [['iphone 17 pro max', 'casetify iphone 17 pro max', 'privacy screen iphone 17 pro max', 'protector para iphone 17 pro max', 'iphone 17 pro']],
      'iphone 17'
    );
    assert.deepEqual([...ranked].sort(), ['iphone 17 pro', 'iphone 17 pro max']);
  });

  it('still answers when no suggestion starts with the typed word', () => {
    assert.deepEqual(rankSuggestions([['samsung galaxy s25 ultra']], 'galaxy s25'), ['samsung galaxy s25 ultra']);
  });
});

describe('buildCatalogResults', () => {
  it('names products, reads brand from the catalog, and borrows its capitalisation', () => {
    const catalog: CatalogProduct[] = [
      { id: '0190199222984', title: 'iPhone 11', brand: 'Apple', model: '11', categoryPath: 'Mobile Phones', category: 'electronics', warrantyMonths: 12 },
    ];
    const results = buildCatalogResults({
      query: 'apple iphone',
      suggestionLists: [['apple iphone 17 pro', 'apple iphone 11'], ['apple iphone 17 pro']],
      catalog,
    });
    assert.equal(results[0]?.title, 'Apple iPhone 17 Pro');
    assert.equal(results[0]?.brand, 'Apple');
    assert.equal(results[0]?.model, 'iPhone 17 Pro');
    assert.equal(results[0]?.category, 'electronics');
    assert.equal(results[0]?.warrantyMonths, 12);
    const catalogued = results.find((product) => product.id === '0190199222984');
    assert.equal(catalogued?.brand, 'Apple');
  });

  it('upgrades a suggestion to the catalogued product with the same name', () => {
    const results = buildCatalogResults({
      query: 'iphone',
      suggestionLists: [['iphone 11']],
      catalog: [{ id: '0190199222984', title: 'iPhone 11', brand: 'Apple', model: '', categoryPath: '', imageUrl: 'https://images.example.com/a.jpg' }],
    });
    assert.equal(results.length, 1);
    assert.equal(results[0]?.id, '0190199222984');
    assert.equal(results[0]?.imageUrl, 'https://images.example.com/a.jpg');
  });

  it('formats model codes without any list of models', () => {
    const [first] = buildCatalogResults({ query: 'sony', suggestionLists: [['sony wh-1000xm6']], catalog: [] });
    assert.equal(first?.title, 'Sony WH-1000XM6');
    assert.equal(first?.category, undefined);
    assert.equal(first?.warrantyMonths, undefined);
  });

  it('caps the list', () => {
    const names = Array.from({ length: 30 }, (_, index) => `acme widget ${index + 1}`);
    assert.ok(buildCatalogResults({ query: 'acme', suggestionLists: [names], catalog: [] }).length <= 12);
  });
});

describe('category from the longer suggestions for the same name', () => {
  const build = (name: string, ...longer: string[]) =>
    buildCatalogResults({ query: name.split(' ')[0] ?? name, suggestionLists: [[name, ...longer]], catalog: [] }).find((product) => product.id === `suggest:${name.replace(/ /g, '-')}`);

  it('reaches wine, tailored clothing and art, and lets a wine fridge stay an appliance', () => {
    assert.equal(inferCatalogCategory('penfolds grange red wine')?.category, 'wine');
    assert.equal(inferCatalogCategory('loro piana cashmere overcoat')?.category, 'apparel');
    assert.equal(inferCatalogCategory('signed lithograph')?.category, 'collectibles');
    assert.equal(inferCatalogCategory('vintec wine fridge')?.category, 'appliances');
    assert.equal(inferCatalogCategory('church dress shoes')?.category, 'footwear');
    assert.equal(inferCatalogCategory('omega dress watch')?.category, 'watches');
  });

  it('reads "earbuds" off the suggestions for a name that has no type word', () => {
    const product = build('denon perl pro', 'denon perl pro earbuds', 'denon perl pro true wireless anc in-ear headphones', 'denon perl pro review');
    assert.equal(product?.category, 'audio');
    assert.equal(product?.warrantyMonths, 24);
  });

  it('needs two suggestions to agree', () => {
    assert.equal(build('acme zed 9', 'acme zed 9 headphones')?.category, undefined);
  });

  it('does not let accessories, comparisons or a tie decide', () => {
    assert.equal(build('acme zed 9', 'acme zed 9 camera lens protector', 'acme zed 9 camera lens cover')?.category, undefined);
    assert.equal(build('acme zed 9', 'acme zed 9 vs acme zed 8 camera', 'acme zed 9 vs acme zed 8 camera review')?.category, undefined);
    assert.equal(build('acme zed 9', 'acme zed 9 headphones', 'acme zed 9 camera')?.category, undefined);
  });

  it('keeps the category the title itself names', () => {
    assert.equal(build('acme zed 9 camera', 'acme zed 9 camera headphones', 'acme zed 9 camera headphones case')?.category, 'cameras');
  });
});

describe('parsePagePhotos', () => {
  it('keeps pages with a photo, best match first', () => {
    const body = pages({ title: 'Aaa', image: 'https://upload.wikimedia.org/a.jpg' }, { title: 'No photo' }, { title: 'Bbb', image: 'https://upload.wikimedia.org/b.jpg' });
    assert.deepEqual(parsePagePhotos(body), [
      { title: 'Aaa', imageUrl: 'https://upload.wikimedia.org/a.jpg' },
      { title: 'Bbb', imageUrl: 'https://upload.wikimedia.org/b.jpg' },
    ]);
  });

  it('keeps the PNG rendering of a vector product illustration', () => {
    const url = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6e/IPhone_17_Pro_Vector.svg/500px-IPhone_17_Pro_Vector.svg.png?utm_source=en.wikipedia.org';
    assert.deepEqual(parsePagePhotos(pages({ title: 'IPhone 17 Pro', image: url })), [{ title: 'IPhone 17 Pro', imageUrl: url }]);
    const silicon = 'https://upload.wikimedia.org/Apple_Silicon_chip.jpg';
    assert.equal(parsePagePhotos(pages({ title: 'Apple Silicon', image: silicon })).length, 1);
  });

  it('drops non-https images, logos and junk', () => {
    assert.deepEqual(parsePagePhotos(pages({ title: 'Acme Widget', image: 'http://upload.wikimedia.org/a.jpg' })), []);
    assert.deepEqual(parsePagePhotos(pages({ title: 'Acme Widget', image: 'https://upload.wikimedia.org/Acme_logo.png' })), []);
    assert.deepEqual(parsePagePhotos(pages({ title: 'Acme Widget', image: 'https://upload.wikimedia.org/500px-IOS_wordmark_%282017%29.svg.png' })), []);
    assert.deepEqual(parsePagePhotos(pages({ title: 'Acme Widget', image: 'https://upload.wikimedia.org/Flag_of_Acme.svg.png' })), []);
    for (const body of [null, {}, { query: {} }, { query: { pages: 4 } }, 'x']) assert.deepEqual(parsePagePhotos(body), []);
  });
});

describe('photoFor', () => {
  const photo = (title: string): { title: string; imageUrl: string } => ({ title, imageUrl: `https://upload.wikimedia.org/${title.replace(/ /g, '_')}.jpg` });

  it('uses the page for the product, or for its family', () => {
    assert.equal(photoFor('iPhone 17 Pro', [photo('IPhone 17 Pro')]), photo('IPhone 17 Pro').imageUrl);
    assert.equal(photoFor('Apple iPhone 17 Pro Max', [photo('IPhone 17 Pro')]), photo('IPhone 17 Pro').imageUrl);
    assert.equal(photoFor('Samsung Galaxy S25 Ultra 256GB', [photo('Samsung Galaxy S25')]), photo('Samsung Galaxy S25').imageUrl);
  });

  it('takes the most specific page', () => {
    assert.equal(photoFor('iPhone 17 Pro Max', [photo('IPhone 17'), photo('IPhone 17 Pro')]), photo('IPhone 17 Pro').imageUrl);
  });

  it('never uses a photo of something else', () => {
    // a different kind of product
    assert.equal(photoFor('Samsung Fridge With Screen', [photo('Smart refrigerator'), photo('Samsung Galaxy Camera')]), undefined);
    assert.equal(photoFor('Apple Earbuds', [photo('Apple headphones'), photo('AirPods')]), undefined);
    // a different model, newer or older
    assert.equal(photoFor('iPhone 16e', [photo('IPhone 16')]), undefined);
    assert.equal(photoFor('iPhone 17', [photo('IPhone 17 Pro')]), undefined);
    assert.equal(photoFor('iPhone 15', [photo('IPhone 17 Pro'), photo('IPhone 15 Pro')]), undefined);
    // too generic, or too little of the name
    assert.equal(photoFor('Apple iPhone', [photo('IPhone')]), undefined);
    assert.equal(photoFor('Acme Zed 9 Pro Max Plus', [photo('Acme Zed')]), undefined);
    assert.equal(photoFor('Denon Perl Pro', []), undefined);
  });
});

/** A PNG, JPEG or WebP made of just enough bytes for its header to be read and for it to count as a real file. */
const FILLER = 6_000;
function png(width: number, height: number, filler = FILLER): Uint8Array {
  const bytes = new Uint8Array(24 + filler);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}
function jpeg(width: number, height: number, filler = FILLER): Uint8Array {
  const bytes = new Uint8Array(40 + filler);
  // Start of image, a 16-byte JFIF block, then the frame header that carries the size.
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  bytes.set([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03], 20);
  return bytes;
}
function webp(kind: 'VP8 ' | 'VP8L' | 'VP8X', width: number, height: number, filler = FILLER): Uint8Array {
  const bytes = new Uint8Array(30 + filler);
  const text = (at: number, value: string) => bytes.set([...value].map((char) => char.charCodeAt(0)), at);
  text(0, 'RIFF');
  text(8, 'WEBP');
  text(12, kind);
  if (kind === 'VP8 ') {
    bytes.set([0x9d, 0x01, 0x2a], 23);
    bytes.set([width & 0xff, width >> 8, height & 0xff, height >> 8], 26);
  } else if (kind === 'VP8L') {
    bytes[20] = 0x2f;
    const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
    bytes.set([bits & 0xff, (bits >>> 8) & 0xff, (bits >>> 16) & 0xff, (bits >>> 24) & 0xff], 21);
  } else {
    bytes.set([(width - 1) & 0xff, ((width - 1) >> 8) & 0xff, ((width - 1) >> 16) & 0xff], 24);
    bytes.set([(height - 1) & 0xff, ((height - 1) >> 8) & 0xff, ((height - 1) >> 16) & 0xff], 27);
  }
  return bytes;
}

interface ImageRoute {
  status?: number;
  type?: string;
  bytes?: Uint8Array;
  /** What `Content-Length` says, when it is not the length of `bytes`. */
  length?: number;
  /** A `Content-Range` answer, as a server sends for the part asked for. */
  range?: string;
}

/** What a server answers for a picture. */
function imageResponse(route: ImageRoute | undefined) {
  if (!route) return { ok: false, status: 404, json: async () => ({}) };
  const status = route.status ?? 200;
  const bytes = route.bytes ?? png(800, 800);
  const headers: Record<string, string> = {
    'content-type': route.type ?? 'image/png',
    'content-length': String(route.length ?? bytes.length),
    ...(route.range ? { 'content-range': route.range } : {}),
  };
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({}),
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
  };
}

/** Every source the photo lookup asks, and the pictures they point to. */
function photoWorld(world: { wikipedia?: unknown; commons?: unknown; duckduckgo?: unknown[]; token?: boolean; images?: Record<string, ImageRoute> }) {
  const calls: { url: string; headers?: Record<string, string> }[] = [];
  const fetchImpl = async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, headers: init?.headers });
    if (url.includes('en.wikipedia.org')) return reply(world.wikipedia ?? { batchcomplete: '' });
    if (url.includes('commons.wikimedia.org/w/api.php')) return reply(world.commons ?? { batchcomplete: '' });
    if (url.startsWith('https://duckduckgo.com/i.js')) return reply({ results: world.duckduckgo ?? [] });
    if (url.startsWith('https://duckduckgo.com/')) {
      return { ...reply({}), text: async () => (world.token === false ? '<html></html>' : '<html><script>vqd="4-123456789012345678901234567890";</script></html>') };
    }
    return imageResponse(world.images?.[url]);
  };
  return { fetchImpl, calls };
}

const result = (title: string, image: string, extra: Record<string, unknown> = {}) => ({
  title,
  image,
  thumbnail: `https://external-content.duckduckgo.com/iu/?u=${encodeURIComponent(image)}`,
  width: 1000,
  height: 1000,
  ...extra,
});

describe('titleMatches', () => {
  it('accepts a title that is about the product, in any order and form', () => {
    assert.equal(titleMatches('Denon PerL Pro', 'Denon PerL Pro - Premium True Wireless earbuds with personalized sound'), true);
    assert.equal(titleMatches('Goodwe Inverter 10KW', 'GoodWe 10kW Hybrid Inverter - ES Series (Single Phase)'), true);
    assert.equal(titleMatches('Goodwe Inverter 10KW', 'GoodWe 10 kW Hybrid Inverter'), true, '"10 kW" is "10kw"');
    assert.equal(titleMatches('iPhone 17 Pro Max 256GB', 'Apple iPhone 17 Pro Max 256GB - Cosmic Orange'), true);
    assert.equal(titleMatches('Acme Cordless Drill Driver Kit', 'Acme Cordless Drill Driver'), true, 'one plain word of four may be missing');
  });

  it('refuses another person, place or model that shares a word', () => {
    assert.equal(titleMatches('Denon PerL Pro', 'Denon - Point de lendemain (Didot, 1812)'), false);
    assert.equal(titleMatches('iPhone 17 Pro Max', 'Apple iPhone 16 Pro Max'), false, 'the model number must match');
    assert.equal(titleMatches('Goodwe Inverter 10KW', 'GoodWe Inverter 5KW'), false);
    assert.equal(titleMatches('Denon PerL Pro', 'Denon PerL'), false, 'a word of a short name is not optional');
  });

  it('refuses things sold with the product and pages about it, unless the name says so', () => {
    assert.equal(titleMatches('Denon PerL Pro', 'Denon PerL Pro Charging Case Replacement'), false);
    assert.equal(titleMatches('Goodwe Inverter', 'Goodwe Inverter Wifi Dongle'), false);
    assert.equal(titleMatches('Denon PerL Pro', 'Denon PerL Pro review'), false);
    assert.equal(titleMatches('Denon PerL Pro', 'Denon PerL Pro User Manual'), false);
    assert.equal(titleMatches('Apple Earbuds Wireless', 'Hot Sale Apple AirPods 4 Wireless Earbuds'), false);
    assert.equal(titleMatches('Apple Earbuds Wireless', '7 Best Wireless Earbuds Apple'), false);
    assert.equal(titleMatches('Phone Case Clear', 'Clear Phone Case'), true, 'the person asked for a case');
  });

  it('wants the words together, not scattered through a long title', () => {
    assert.equal(titleMatches('Denon PerL Pro', 'Denon makes many things and the one you want is called PerL and then there is Pro'), false);
  });

  it('wants more than the words for a name with no model number', () => {
    assert.equal(titleIsAbout('Apple Earbuds Wireless', 'Apple AirPods 4 Wireless Earbuds'), true);
    assert.equal(titleIsAbout('iPhone Earbuds Wireless', 'Amazon.com: Wireless Earbuds for iPhone 16'), false);
    assert.equal(titleIsAbout('iPhone Earbuds Wireless', 'iPhone Earbuds Wireless Bluetooth'), true);
    assert.equal(titleIsAbout('Goodwe Inverter 10KW', 'Buy GoodWe 10kW Hybrid Inverter online'), true, 'a model number is enough');
  });
});

describe('imageSize', () => {
  it('reads PNG, JPEG and every kind of WebP', () => {
    assert.deepEqual(imageSize(png(1200, 800)), { width: 1200, height: 800 });
    assert.deepEqual(imageSize(jpeg(1000, 562)), { width: 1000, height: 562 });
    assert.deepEqual(imageSize(webp('VP8 ', 368, 368)), { width: 368, height: 368 });
    assert.deepEqual(imageSize(webp('VP8L', 600, 450)), { width: 600, height: 450 });
    assert.deepEqual(imageSize(webp('VP8X', 4000, 3000)), { width: 4000, height: 3000 });
  });

  it('skips the blocks before a JPEG frame, and says nothing for anything else', () => {
    const bytes = jpeg(640, 480);
    assert.deepEqual(imageSize(bytes), { width: 640, height: 480 });
    assert.equal(imageSize(new Uint8Array(6000)), null);
    assert.equal(imageSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), null);
    assert.equal(imageSize(new Uint8Array(0)), null);
  });
});

describe('verifyPhotoUrl', () => {
  const url = 'https://shop.example.com/a.png';
  const check = (route: ImageRoute | undefined, address = url, hint?: { width?: number; height?: number }) =>
    verifyPhotoUrl(address, hint, async () => imageResponse(route));

  it('accepts a photo that loads and is a sensible size', async () => {
    assert.equal(await check({}), true);
    assert.equal(await check({ type: 'image/jpeg', bytes: jpeg(1000, 700) }), true);
    assert.equal(await check({ type: 'image/webp', bytes: webp('VP8 ', 600, 600) }), true);
  });

  it('accepts the part of a big file that was asked for, when the whole file is a sensible size', async () => {
    assert.equal(await check({ status: 206, bytes: png(1000, 1000, 60_000), range: 'bytes 0-65535/190000' }), true);
    assert.equal(await check({ status: 206, bytes: png(1000, 1000, 60_000), range: 'bytes 0-65535/9000000' }), false, 'a 9 MB picture');
  });

  it('asks for only the start of the picture, and for an image', async () => {
    let headers: Record<string, string> | undefined;
    await verifyPhotoUrl(url, {}, async (_url, init) => {
      headers = init?.headers;
      return imageResponse({});
    });
    assert.match(headers?.Range ?? '', /^bytes=0-\d+$/);
    assert.equal(headers?.Accept, 'image/*');
  });

  it('refuses a picture that does not load', async () => {
    assert.equal(await check(undefined), false, 'a 404');
    assert.equal(await check({ status: 403 }), false);
    assert.equal(await check({ status: 301 }), false);
    const down = async () => {
      throw new TypeError('network down');
    };
    assert.equal(await verifyPhotoUrl(url, {}, down), false);
  });

  it('refuses a web page, a drawing, an icon file and an animation', async () => {
    assert.equal(await check({ type: 'text/html; charset=utf-8' }), false);
    assert.equal(await check({ type: 'image/svg+xml', bytes: new TextEncoder().encode('<svg></svg>'.padEnd(6000, ' ')) }), false);
    assert.equal(await check({ type: 'image/x-icon' }), false);
    assert.equal(await check({ type: 'image/gif' }), false);
    assert.equal(await check({ type: 'application/octet-stream' }), false);
  });

  it('refuses a speck, a huge file, an icon-sized picture and a banner', async () => {
    assert.equal(await check({ bytes: png(800, 800, 900) }), false, 'under 4 KB');
    assert.equal(await check({ length: 5_000_000 }), false, 'over 3 MB');
    assert.equal(await check({ bytes: png(64, 64) }), false, 'an icon');
    assert.equal(await check({ bytes: png(1600, 300) }), false, 'a banner');
    assert.equal(await check({ bytes: png(300, 1600) }), false, 'a strip');
  });

  it('falls back to the size the search reported when the file header cannot be read', async () => {
    const unreadable = { bytes: new Uint8Array(6_000) };
    assert.equal(await check(unreadable, url, { width: 900, height: 900 }), true);
    assert.equal(await check(unreadable), false);
    assert.equal(await check(unreadable, url, { width: 100, height: 100 }), false);
  });

  it('only fetches public https addresses', async () => {
    for (const address of ['http://shop.example.com/a.png', 'https://127.0.0.1/a.png', 'https://localhost/a.png', 'https://10.0.0.5/a.png', 'https://nas.local/a.png', 'https://[::1]/a.png', 'ftp://shop.example.com/a.png', 'not a url']) {
      let asked = false;
      assert.equal(
        await verifyPhotoUrl(address, {}, async () => {
          asked = true;
          return imageResponse({});
        }),
        false,
        address
      );
      assert.equal(asked, false, `${address} is never requested`);
    }
  });

  it('needs a response it can read', async () => {
    assert.equal(await verifyPhotoUrl(url, {}, async () => ({ ok: true, status: 200, json: async () => ({}) })), false);
  });
});

describe('the photo sources', () => {
  it('builds the keyless lookups', () => {
    assert.match(commonsImagesUrl('denon perl pro'), /^https:\/\/commons\.wikimedia\.org\/w\/api\.php\?.*gsrnamespace=6.*gsrsearch=denon%20perl%20pro&.*iiprop=url%7Csize%7Cmime&/);
    assert.match(duckDuckGoPageUrl('denon perl pro'), /^https:\/\/duckduckgo\.com\/\?q=denon%20perl%20pro&iax=images/);
    assert.match(duckDuckGoImagesUrl('denon perl pro', '4-123'), /^https:\/\/duckduckgo\.com\/i\.js\?.*q=denon%20perl%20pro&vqd=4-123&/);
    for (const address of [commonsImagesUrl('x'), duckDuckGoPageUrl('x'), duckDuckGoImagesUrl('x', '4-1')]) assert.doesNotMatch(address, /key|secret/i);
  });

  it('reads the DuckDuckGo token however it is quoted', () => {
    assert.equal(parseDuckDuckGoToken("<script>var vqd='4-123456789';</script>".replace("var vqd='", "var vqd=\"").replace("';", "\";")), '4-123456789');
    assert.equal(parseDuckDuckGoToken('x vqd="4-1234-5678" y'), '4-1234-5678');
    assert.equal(parseDuckDuckGoToken('href="/i.js?q=a&vqd=4-99&f=1"'), '4-99');
    assert.equal(parseDuckDuckGoToken('<html>no token</html>'), null);
  });

  it('keeps Commons photos whose file name is about the product, and drops files that are not photos', () => {
    const body = {
      query: {
        pages: {
          '1': { title: 'File:Denon - Point de lendemain (Didot, 1812).djvu', index: 1, imageinfo: [{ mime: 'image/vnd.djvu', url: 'https://upload.wikimedia.org/a.djvu', width: 2000, height: 3000 }] },
          '2': { title: 'File:IPhone 17 Pro (2025-12-28).jpg', index: 3, imageinfo: [{ mime: 'image/jpeg', url: 'https://upload.wikimedia.org/full.jpg', thumburl: 'https://upload.wikimedia.org/thumb.jpg', width: 4032, height: 3024, thumbwidth: 800, thumbheight: 600 }] },
          '3': { title: 'File:IPhone 17 Pro logo.svg', index: 2, imageinfo: [{ mime: 'image/svg+xml', url: 'https://upload.wikimedia.org/logo.svg' }] },
          '4': { title: 'File:IPhone 17 Pro in a case.jpg', index: 4, imageinfo: [{ mime: 'image/jpeg', url: 'https://upload.wikimedia.org/case.jpg', width: 1000, height: 1000 }] },
          '5': { title: 'File:Denon concert.jpg', index: 5, imageinfo: [{ mime: 'image/jpeg', url: 'https://upload.wikimedia.org/concert.jpg', width: 1000, height: 1000 }] },
        },
      },
    };
    assert.deepEqual(parseCommonsImages(body, 'iphone 17 pro'), [
      { url: 'https://upload.wikimedia.org/thumb.jpg', title: 'IPhone 17 Pro (2025-12-28)', source: 'commons', width: 800, height: 600 },
    ]);
    assert.deepEqual(parseCommonsImages(body, 'denon perl pro'), []);
    assert.deepEqual(parseCommonsImages({ batchcomplete: '' }, 'iphone'), []);
    assert.deepEqual(parseCommonsImages(null, 'iphone'), []);
  });

  it('keeps DuckDuckGo results whose title is about the product, once each, over https', () => {
    const body = {
      results: [
        result('Denon PerL Pro - Premium True Wireless earbuds', 'https://www.denon.com/perl-pro.png', { width: 2160, height: 1620 }),
        result('Denon PerL Pro - Premium True Wireless earbuds', 'https://www.denon.com/perl-pro.png'),
        result('Denon PerL Pro True Wireless Earbuds User Manual', 'https://shop.example.com/manual.png'),
        result('Denon PerL Pro logo', 'https://shop.example.com/logo.png'),
        result('Denon PerL Pro', 'http://shop.example.com/insecure.png'),
        result('Denon PerL Pro', 'https://192.168.1.4/internal.png'),
        result('Sennheiser Momentum', 'https://shop.example.com/other.png'),
        result('Denon PerL Pro Black', 'https://shop.example.com/black.png', { thumbnail: 'not a url' }),
      ],
    };
    const found = parseDuckDuckGoImages(body, 'Denon PerL Pro');
    assert.deepEqual(found.map((photo) => photo.url), ['https://www.denon.com/perl-pro.png', 'https://shop.example.com/black.png']);
    assert.match(found[0]?.fallbackUrl ?? '', /^https:\/\/external-content\.duckduckgo\.com\//);
    assert.equal(found[0]?.width, 2160);
    assert.equal(found[1]?.fallbackUrl, undefined);
    assert.deepEqual(parseDuckDuckGoImages({}, 'x'), []);
  });
});

describe('productPhotoQuery', () => {
  it('adds the brand and the model number only when the name lacks them', () => {
    assert.equal(productPhotoQuery('Denon PerL Pro', 'Denon', 'AHC15PL'), 'Denon PerL Pro AHC15PL');
    assert.equal(productPhotoQuery('Era 300', 'Sonos', 'Not specified'), 'Sonos Era 300');
    assert.equal(productPhotoQuery('Sonos Era 300', 'Sonos', 'era 300'), 'Sonos Era 300');
    assert.equal(productPhotoQuery('  Sonos   Era 300 '), 'Sonos Era 300');
  });
});

describe('findProductPhoto', () => {
  const denon = 'Denon PerL Pro';
  const official = 'https://www.denon.com/perl-pro.png';

  it('looks in every source for the brand and model, and returns a picture that has been checked', async () => {
    const world = photoWorld({ duckduckgo: [result('Denon PerL Pro - Premium True Wireless earbuds', official)], images: { [official]: {} } });
    assert.equal(await findProductPhoto(denon, world.fetchImpl), official);
    const asked = world.calls.map((call) => call.url);
    assert.ok(asked.some((url) => url.includes('en.wikipedia.org') && url.includes('gsrsearch=denon%20perl%20pro')));
    assert.ok(asked.some((url) => url.includes('commons.wikimedia.org') && url.includes('gsrsearch=denon%20perl%20pro')));
    assert.ok(asked.some((url) => url.startsWith('https://duckduckgo.com/i.js') && url.includes('q=Denon%20PerL%20Pro')));
    assert.ok(asked.includes(official), 'the picture itself was fetched before it was used');
  });

  it('asks Wikipedia and Commons without the capacity, and DuckDuckGo with the whole name', async () => {
    const world = photoWorld({});
    await findProductPhoto('iPhone 17 Pro Max 512GB', world.fetchImpl);
    const asked = world.calls.map((call) => call.url);
    assert.ok(asked.some((url) => url.includes('en.wikipedia.org') && url.includes('gsrsearch=iphone%2017%20pro%20max&')));
    assert.ok(asked.some((url) => url.startsWith('https://duckduckgo.com/i.js') && url.includes('q=iPhone%2017%20Pro%20Max%20512GB')));
  });

  it('skips a picture that does not load, is a drawing, or is the wrong shape, and takes the next that passes', async () => {
    const lost = 'https://a.example.com/lost.png';
    const drawing = 'https://b.example.com/drawing.png';
    const banner = 'https://c.example.com/banner.png';
    const good = 'https://d.example.com/good.png';
    const world = photoWorld({
      duckduckgo: [
        result('Denon PerL Pro earbuds', lost),
        result('Denon PerL Pro earbuds', drawing),
        result('Denon PerL Pro earbuds', banner),
        result('Denon PerL Pro earbuds', good),
      ],
      images: { [drawing]: { type: 'image/svg+xml' }, [banner]: { bytes: png(1800, 300) }, [good]: {} },
    });
    assert.equal(await findProductPhoto(denon, world.fetchImpl), good);
  });

  it('uses DuckDuckGo\u2019s own copy when the original cannot be loaded', async () => {
    const original = 'https://protected.example.com/perl-pro.png';
    const world = photoWorld({ duckduckgo: [result('Denon PerL Pro earbuds', original)] });
    const copy = `https://external-content.duckduckgo.com/iu/?u=${encodeURIComponent(original)}`;
    const withCopy = photoWorld({ duckduckgo: [result('Denon PerL Pro earbuds', original)], images: { [copy]: {} } });
    assert.equal(await findProductPhoto(denon, world.fetchImpl), undefined);
    assert.equal(await findProductPhoto(denon, withCopy.fetchImpl), copy);
  });

  it('prefers a Wikipedia photo, then Commons, then a retail picture, then a drawing', async () => {
    const wiki = 'https://upload.wikimedia.org/iphone-17-pro.jpg';
    const commons = 'https://upload.wikimedia.org/commons/iphone-17-pro.jpg';
    const retail = 'https://shop.example.com/iphone-17-pro.png';
    const drawing = 'https://upload.wikimedia.org/IPhone_17_Pro_Vector.svg.png';
    const commonsBody = { query: { pages: { '1': { title: 'File:IPhone 17 Pro.jpg', index: 1, imageinfo: [{ mime: 'image/jpeg', url: commons, width: 800, height: 600 }] } } } };
    const all = { [wiki]: {}, [commons]: {}, [retail]: {}, [drawing]: {} };
    const ddg = [result('Apple iPhone 17 Pro', retail)];
    const title = 'iPhone 17 Pro';

    assert.equal(await findProductPhoto(title, photoWorld({ wikipedia: pages({ title: 'IPhone 17 Pro', image: wiki }), commons: commonsBody, duckduckgo: ddg, images: all }).fetchImpl), wiki);
    assert.equal(await findProductPhoto(title, photoWorld({ commons: commonsBody, duckduckgo: ddg, images: all }).fetchImpl), commons);
    assert.equal(await findProductPhoto(title, photoWorld({ duckduckgo: ddg, images: all }).fetchImpl), retail);
    assert.equal(await findProductPhoto(title, photoWorld({ wikipedia: pages({ title: 'IPhone 17 Pro', image: drawing }), duckduckgo: ddg, images: all }).fetchImpl), retail);
    assert.equal(await findProductPhoto(title, photoWorld({ wikipedia: pages({ title: 'IPhone 17 Pro', image: drawing }), images: all }).fetchImpl), drawing);
  });

  it('puts a title that holds the whole name ahead of one that merely opens with the brand', async () => {
    const loose = 'https://a.example.com/loose.png';
    const exact = 'https://b.example.com/exact.png';
    const world = photoWorld({
      duckduckgo: [result('Denon PerL true wireless Pro', loose), result('Denon PerL Pro True Wireless Earbuds', exact)],
      images: { [loose]: {}, [exact]: {} },
    });
    assert.equal(await findProductPhoto(denon, world.fetchImpl), exact);
  });

  it('gives no photo when no title is about the product, however many pictures load', async () => {
    const stranger = 'https://shop.example.com/other.png';
    const world = photoWorld({
      duckduckgo: [result('Sennheiser Momentum True Wireless', stranger), result('Denon PerL Pro review', stranger)],
      images: { [stranger]: {} },
    });
    assert.equal(await findProductPhoto(denon, world.fetchImpl), undefined);
    assert.equal(world.calls.some((call) => call.url === stranger), false, 'a picture is not even fetched unless its title matches');
  });

  it('gives no photo when the sources have nothing, are down, or never answer', async () => {
    assert.equal(await findProductPhoto(denon, photoWorld({ token: false }).fetchImpl), undefined);
    const down = async () => {
      throw new TypeError('network down');
    };
    assert.equal(await findProductPhoto(denon, down), undefined);
    const hang = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    assert.equal(await findProductPhoto(denon, hang, 10), undefined);
    assert.equal(await findProductPhoto('x', photoWorld({}).fetchImpl), undefined);
  });

  it('checks at most six pictures', async () => {
    const urls = Array.from({ length: 10 }, (_, index) => `https://shop${index}.example.com/p.png`);
    const world = photoWorld({ duckduckgo: urls.map((url) => result('Denon PerL Pro earbuds', url)) });
    assert.equal(await findProductPhoto(denon, world.fetchImpl), undefined);
    assert.equal(world.calls.filter((call) => /^https:\/\/shop\d\.example\.com/.test(call.url)).length, 6);
  });
});

describe('createClientPhotoSearch', () => {
  const edge = 'https://edge.example.com/denon.png';

  it('uses the picture lookup-product found, and does not search again', async () => {
    let direct = 0;
    const search = createClientPhotoSearch({ lookup: async () => edge, direct: async () => (direct += 1, undefined) });
    assert.equal(await search('Denon PerL Pro'), edge);
    assert.equal(direct, 0);
  });

  it('searches directly when lookup-product is missing, failing, empty, or gives an address that is not public https', async () => {
    const found = 'https://direct.example.com/denon.png';
    for (const lookup of [
      undefined,
      async () => null,
      async () => {
        throw new Error('not deployed');
      },
      async () => 'http://edge.example.com/denon.png',
      async () => 'https://10.0.0.1/denon.png',
    ]) {
      const search = createClientPhotoSearch({ lookup, direct: async () => found });
      assert.equal(await search('Denon PerL Pro'), found);
    }
  });

  it('moves on at the deadline when lookup-product never answers, and aborts that request', async () => {
    let aborted = false;
    const search = createClientPhotoSearch({
      edgeTimeoutMs: 10,
      lookup: (_title, signal) =>
        new Promise<string | null>(() => {
          signal.addEventListener('abort', () => {
            aborted = true;
          });
        }),
      direct: async () => 'https://direct.example.com/denon.png',
    });
    assert.equal(await search('Denon PerL Pro'), 'https://direct.example.com/denon.png');
    assert.equal(aborted, true);
  });

  it('does not search for a title too short to mean anything', async () => {
    let asked = false;
    const search = createClientPhotoSearch({ direct: async () => ((asked = true), undefined) });
    assert.equal(await search(' ab '), undefined);
    assert.equal(asked, false);
  });
});

describe('dedupeCatalogProducts', () => {
  it('keeps the barcode row when the same title appears twice', () => {
    const merged = dedupeCatalogProducts([
      { id: 'suggest:lg-c1', title: 'LG C1', brand: '', model: '', categoryPath: '' },
      { id: '8806091234567', title: 'LG C1', brand: 'LG', model: 'C1', categoryPath: '', category: 'electronics' },
    ]);
    assert.equal(merged.length, 1);
    assert.equal(merged[0]?.id, '8806091234567');
  });
});

describe('searchProductCatalog', () => {
  it('returns clean, categorised products from the live suggestion feeds', async () => {
    const { fetchImpl, calls } = liveFetch({
      google: ['lg television', ['lg television', 'lg television 55 inch', 'lg television remote', 'lg television support']],
      amazon: amazon('lg television 55 inch smart tv', 'lg television 55 inch', 'lg televisions on sale'),
    });
    const products = await searchProductCatalog('lg television', fetchImpl);
    assert.deepEqual(products.map((product) => product.title), ['LG Television 55 Inch', 'LG Television 55 Inch Smart TV']);
    assert.equal(products[0]?.category, 'appliances');
    assert.equal(products[0]?.warrantyMonths, 24);

    assert.equal(calls.length, 4);
    for (const call of calls) assert.match(call.headers?.['User-Agent'] ?? '', /Regista/);
  });

  it('gives a product a photo only when a page is about that product, and the right category without a type word', async () => {
    const { fetchImpl } = liveFetch({
      google: [
        'denon perl',
        ['denon perl pro', 'denon perl pro earbuds', 'denon perl pro true wireless anc in-ear headphones', 'denon perl pro review', 'denon perl pro charging case replacement'],
      ],
    });
    const [denon] = await searchProductCatalog('denon perl', fetchImpl);
    assert.equal(denon?.title, 'Denon Perl Pro');
    assert.equal(denon?.category, 'audio');
    assert.equal(denon?.warrantyMonths, 24);
    assert.equal(denon?.imageUrl, undefined, 'no page is about it, so no photo');

    const phones = liveFetch({
      google: ['iphone 17', ['iphone 17 pro max']],
      pages: pages({ title: 'IPhone 17 Pro', image: 'https://upload.wikimedia.org/iphone-17-pro.jpg' }, { title: 'IPhone', image: 'https://upload.wikimedia.org/iphone.jpg' }),
    });
    const [phone] = await searchProductCatalog('iPhone 17', phones.fetchImpl);
    assert.equal(phone?.title, 'iPhone 17 Pro Max');
    assert.equal(phone?.imageUrl, 'https://upload.wikimedia.org/iphone-17-pro.jpg');
  });

  it('still answers when one feed is busy and another is down', async () => {
    const fetchImpl = async (url: string) => {
      if (url.includes('google')) return reply({}, 429);
      if (url.includes('amazon')) throw new TypeError('network down');
      return reply({ products: [{ code: '0190199222984', product_name: 'iPhone 11', brands: 'Apple', categories: 'Mobile Phones' }] });
    };
    const products = await searchProductCatalog('iphone', fetchImpl);
    assert.equal(products[0]?.id, '0190199222984');
  });

  it('returns no matches when every source answers and none has the product', async () => {
    assert.deepEqual(await searchProductCatalog('zzzz qqqq', liveFetch({}).fetchImpl), []);
  });

  it('finds the product when a word is misspelt, by asking how the words are spelt and searching again', async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: string) => {
      calls.push(url);
      const asked = decodeURIComponent(/[?&](?:q|prefix)=([^&]*)/.exec(url)?.[1] ?? '');
      if (url.includes('suggestqueries.google.com') && !url.includes('ds=sh')) {
        return reply(['goodwee inverter', ['goodwe inverter', 'goodwe inverter app', 'good wee inverter']]);
      }
      // The shopping feed answers only the right spelling, as the live one does.
      if (url.includes('suggestqueries.google.com') && asked === 'goodwe inverter') {
        return reply(['goodwe inverter', ['goodwe inverter 10kw', 'goodwe hybrid inverter', 'goodwe inverter wifi dongle', 'goodwe battery installation']]);
      }
      if (url.includes('wikipedia.org')) return reply({ batchcomplete: '' });
      if (url.includes('completion.amazon.com')) return reply({ suggestions: [] });
      return reply(url.includes('suggestqueries.google.com') ? ['q', []] : { products: [] });
    };
    const products = await searchProductCatalog('goodwee inverter', fetchImpl);
    assert.deepEqual(products.map((product) => product.title).sort(), ['Goodwe Hybrid Inverter', 'Goodwe Inverter 10KW']);
    assert.equal(products[0]?.category, 'appliances');
    assert.equal(products[0]?.warrantyMonths, 24);
    assert.equal(calls.filter((url) => url.includes('ds=sh')).length, 2, 'the shopping feed is asked as typed, then as corrected');
  });

  it('does not ask about spelling when the search already found something', async () => {
    const { fetchImpl, calls } = liveFetch({ google: ['lg television', ['lg television 55 inch']] });
    await searchProductCatalog('lg television', fetchImpl);
    assert.equal(calls.filter((call) => !call.url.includes('ds=sh') && call.url.includes('suggestqueries.google.com')).length, 0);
  });

  it('does not rewrite a search into a different one when the suggestions are not its spelling', async () => {
    const { fetchImpl } = liveFetch({ googleWeb: ['zzzz qqqq', ['pizza queen', 'zzzz qqqq app']] });
    assert.deepEqual(await searchProductCatalog('zzzz qqqq', fetchImpl), []);
  });

  it('treats a spelling lookup that fails as no matches', async () => {
    const fetchImpl = async (url: string) => {
      if (url.includes('suggestqueries.google.com') && !url.includes('ds=sh')) return reply({}, 429);
      return reply(url.includes('suggestqueries.google.com') ? ['q', []] : url.includes('amazon') ? { suggestions: [] } : { products: [] });
    };
    assert.deepEqual(await searchProductCatalog('goodwee inverter', fetchImpl), []);
  });

  it('gives up on a source that never answers, and treats the delay as no matches', async () => {
    const fetchImpl = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    assert.deepEqual(await searchProductCatalog('iphone', fetchImpl, 10), []);
  });

  it('fails as offline only when every source is unreachable', async () => {
    const fetchImpl = async () => {
      throw new TypeError('network down');
    };
    await assert.rejects(
      () => searchProductCatalog('iphone', fetchImpl),
      (error: unknown) => error instanceof CatalogSearchError && error.reason === 'offline'
    );
  });

  it('ignores a query too short to search', async () => {
    const { fetchImpl, calls } = liveFetch({});
    assert.deepEqual(await searchProductCatalog(' a ', fetchImpl), []);
    assert.equal(calls.length, 0);
  });
});

describe('createClientCatalogSearch', () => {
  const hit: CatalogProduct[] = [{ id: 'suggest:iphone-17', title: 'iPhone 17', brand: '', model: '', categoryPath: '' }];

  it('uses lookup-product first and does not repeat the work on the phone', async () => {
    const search = createClientCatalogSearch({ lookup: async () => hit, direct: async () => assert.fail('unexpected fallback') });
    assert.deepEqual(await search('iphone'), hit);
  });

  for (const [label, lookup] of Object.entries({
    'not configured': undefined,
    'empty': async (): Promise<CatalogProduct[]> => [],
    'malformed': async (): Promise<null> => null,
    'failing': async (): Promise<CatalogProduct[]> => {
      throw new Error('Function not deployed');
    },
  })) {
    it(`searches the live endpoints directly, once, when lookup-product is ${label}`, async () => {
      const queries: string[] = [];
      const search = createClientCatalogSearch({
        lookup,
        direct: async (query) => {
          queries.push(query);
          return hit;
        },
      });
      assert.deepEqual(await search(' iphone  '), hit);
      assert.deepEqual(queries, ['iphone']);
    });
  }

  it('moves on at the deadline even if lookup-product never settles, and aborts that request', async () => {
    let signal: AbortSignal | undefined;
    const search = createClientCatalogSearch({
      lookup: (_query, abort) => {
        signal = abort;
        return new Promise(() => {});
      },
      edgeTimeoutMs: 5,
      direct: async () => {
        assert.equal(signal?.aborted, true);
        return hit;
      },
    });
    assert.deepEqual(await search('iphone'), hit);
  });
});
