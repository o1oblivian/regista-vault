import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  absoluteImageUrl,
  cleanPageDetails,
  fieldsFromPage,
  isDownloadableImageUrl,
  largestImageUrl,
  parsePageMessage,
  pickBestImage,
  searchPhrase,
  webAddress,
  type PageImage,
} from './pageImage';
import { COLLECT_IMAGES_SCRIPT, PAGE_DETAILS_SCRIPT, pickModeScript } from './pageScripts';

test('only a search names the product', () => {
  assert.equal(searchPhrase('  Sony WH-1000XM5 '), 'Sony WH-1000XM5');
  assert.equal(searchPhrase('https://www.sony.com/headphones'), '');
  assert.equal(searchPhrase('sony.com'), '');
  assert.equal(searchPhrase(''), '');
});

test('what is typed becomes a web address or a search', () => {
  assert.equal(webAddress('  '), '');
  assert.equal(webAddress('https://www.sony.com/en/headphones'), 'https://www.sony.com/en/headphones');
  assert.equal(webAddress('sony.com/headphones'), 'https://sony.com/headphones');
  assert.equal(webAddress('www.bestbuy.com'), 'https://www.bestbuy.com');
  assert.equal(webAddress('Sony WH-1000XM5'), 'https://www.google.com/search?q=Sony%20WH-1000XM5');
  assert.equal(webAddress('3.5mm audio cable'), 'https://www.google.com/search?q=3.5mm%20audio%20cable');
});

function image(overrides: Partial<PageImage> & { url: string }): PageImage {
  return { width: 800, height: 800, source: 'page', alt: '', top: 300, ...overrides };
}

test('only plain web pictures can be downloaded', () => {
  assert.equal(isDownloadableImageUrl('https://cdn.shop.com/p/123.jpg?w=800'), true);
  assert.equal(isDownloadableImageUrl('http://cdn.shop.com/p/123.webp'), true);
  assert.equal(isDownloadableImageUrl('data:image/png;base64,AAAA'), false);
  assert.equal(isDownloadableImageUrl('blob:https://shop.com/1234'), false);
  assert.equal(isDownloadableImageUrl('https://shop.com/logo.svg'), false);
  assert.equal(isDownloadableImageUrl('https://shop.com/spin.gif?x=1'), false);
  assert.equal(isDownloadableImageUrl('/relative/photo.jpg'), false);
});

test('the product photo wins over a logo, a banner and an icon', () => {
  const best = pickBestImage([
    image({ url: 'https://shop.com/assets/logo-main.png', width: 600, height: 600 }),
    image({ url: 'https://shop.com/banner/sale.jpg', width: 1600, height: 300 }),
    image({ url: 'https://shop.com/img/icon-cart.png', width: 512, height: 512 }),
    image({ url: 'https://shop.com/img/espresso-front.jpg', width: 1000, height: 1000, top: 250 }),
  ]);
  assert.equal(best?.url, 'https://shop.com/img/espresso-front.jpg');
});

test('the largest visible photo beats a social card and a sizing badge', () => {
  const best = pickBestImage([
    image({ url: 'https://shop.com/img/unisex-sizing.png', width: 400, height: 400, area: 200 * 180 }),
    image({ url: 'https://shop.com/og.jpg', width: 0, height: 0, source: 'meta' }),
    image({ url: 'https://shop.com/img/hero-lifestyle.jpg', width: 2000, height: 1500, top: 100, area: 320 * 240 }),
  ]);
  assert.equal(best?.url, 'https://shop.com/img/hero-lifestyle.jpg');
});

test('a social card is used when the page has no photo large enough', () => {
  const best = pickBestImage([
    image({ url: 'https://shop.com/img/icon.png', width: 64, height: 64 }),
    image({ url: 'https://shop.com/og.jpg', width: 0, height: 0, source: 'meta' }),
  ]);
  assert.equal(best?.url, 'https://shop.com/og.jpg');
});

test('picture addresses are made absolute, and the widest srcset entry wins', () => {
  assert.equal(absoluteImageUrl('/img/shoe.jpg', 'https://shop.com/p/omni'), 'https://shop.com/img/shoe.jpg');
  assert.equal(absoluteImageUrl('//cdn.shop.com/shoe.jpg', 'https://shop.com/p/omni'), 'https://cdn.shop.com/shoe.jpg');
  assert.equal(absoluteImageUrl('data:image/gif;base64,AAAA', 'https://shop.com/p/omni'), '');
  assert.equal(
    largestImageUrl('/img/shoe-400.jpg', '/img/shoe-400.jpg 400w, /img/shoe-1600.jpg 1600w', 'https://shop.com/p/omni'),
    'https://shop.com/img/shoe-1600.jpg'
  );
});

test('small pictures and strips are never chosen', () => {
  assert.equal(pickBestImage([image({ url: 'https://shop.com/a.jpg', width: 120, height: 120 })]), null);
  assert.equal(pickBestImage([image({ url: 'https://shop.com/b.jpg', width: 2000, height: 400 })]), null);
  assert.equal(pickBestImage([]), null);
});

test('words from the search break a tie between similar pictures', () => {
  const best = pickBestImage(
    [
      image({ url: 'https://shop.com/img/1.jpg', alt: 'Related: blender' }),
      image({ url: 'https://shop.com/img/2.jpg', alt: 'Breville Barista Express espresso machine' }),
    ],
    'Breville Barista Express'
  );
  assert.equal(best?.url, 'https://shop.com/img/2.jpg');
});

test('the same picture listed twice is only weighed once', () => {
  const best = pickBestImage([image({ url: 'https://shop.com/a.jpg' }), image({ url: 'https://shop.com/a.jpg', source: 'meta' })]);
  assert.equal(best?.url, 'https://shop.com/a.jpg');
  assert.equal(best?.source, 'page');
});

test('a picture whose size is unknown is still a candidate', () => {
  const best = pickBestImage([image({ url: 'https://shop.com/og.jpg', width: 0, height: 0, source: 'meta' })]);
  assert.equal(best?.url, 'https://shop.com/og.jpg');
});

test('messages from the page are read, and anything else is ignored', () => {
  assert.deepEqual(parsePageMessage('{"type":"pickMiss"}'), { type: 'pickMiss' });
  assert.deepEqual(parsePageMessage('{"type":"picked","url":"https://a.com/x.jpg","page":"https://a.com","alt":"Kettle"}'), {
    type: 'picked',
    url: 'https://a.com/x.jpg',
    page: 'https://a.com',
    alt: 'Kettle',
    details: { name: '', brand: '', model: '', url: '' },
  });
  assert.equal(parsePageMessage('{"type":"picked","url":""}'), null);
  assert.equal(parsePageMessage('not json'), null);
  assert.equal(parsePageMessage('null'), null);
  assert.equal(parsePageMessage('{"type":"something else"}'), null);

  const parsed = parsePageMessage(
    JSON.stringify({
      type: 'images',
      title: 'Kettle',
      url: 'https://a.com/kettle',
      images: [
        { url: 'https://a.com/1.jpg', width: 900, height: 900.4, source: 'page', alt: 'x', top: 20 },
        { url: '', width: 1, height: 1, source: 'page' },
        { url: 'https://a.com/2.jpg', source: 'unknown' },
        'garbage',
      ],
    })
  );
  assert.equal(parsed?.type, 'images');
  if (parsed?.type === 'images') {
    assert.equal(parsed.images.length, 1);
    assert.equal(parsed.images[0].height, 900);
  }
});

test('the scripts sent into the page are valid JavaScript', () => {
  assert.doesNotThrow(() => new Function(COLLECT_IMAGES_SCRIPT));
  assert.doesNotThrow(() => new Function(PAGE_DETAILS_SCRIPT));
  assert.doesNotThrow(() => new Function(pickModeScript(true)));
  assert.doesNotThrow(() => new Function(pickModeScript(false)));
});

test('a product page title loses the store suffix, the style code and the entities', () => {
  const details = cleanPageDetails({
    name: 'Saucony Men&#39;s Progrid Omni 9 [S70832-6] | Saucony',
    brand: '',
    url: 'https://www.saucony.com/en/product',
  });
  assert.equal(details.name, "Saucony Men's Progrid Omni 9");
  assert.equal(details.model, 'S70832-6');
  assert.equal(details.brand, 'Saucony');
  assert.equal(details.url, 'https://www.saucony.com/en/product');
});

test('page details fill only the blank item fields', () => {
  const filled = fieldsFromPage(
    { name: 'Already named', brand: '' },
    { name: 'From the page', brand: 'Saucony', model: 'S70832-6', url: 'https://www.saucony.com/p' },
    'file:///photo.jpg'
  );
  assert.equal(filled.name, 'Already named');
  assert.equal(filled.brand, 'Saucony');
  assert.equal(filled.modelNumber, 'S70832-6');
  assert.equal(filled.sourceUrl, 'https://www.saucony.com/p');
  assert.equal(filled.photo, 'file:///photo.jpg');
});

test('a tap in pick mode reports the picture under an invisible overlay, and a tap on nothing is a miss', () => {
  const sent: string[] = [];
  let handler: ((event: Record<string, unknown>) => void) | undefined;
  const overlay = { tagName: 'DIV', alt: '' };
  const photo = {
    tagName: 'IMG',
    currentSrc: '/img/kettle-large.jpg',
    src: '',
    alt: 'Kettle',
    naturalWidth: 1200,
    naturalHeight: 900,
    style: { outline: '' },
    getAttribute: () => null,
    setAttribute: () => undefined,
    removeAttribute: () => undefined,
    getBoundingClientRect: () => ({ width: 280, height: 200, top: 80, bottom: 280 }),
  };
  const badge = {
    tagName: 'IMG',
    currentSrc: 'https://shop.com/assets/unisex-sizing.png',
    src: '',
    alt: 'Unisex sizing',
    naturalWidth: 80,
    naturalHeight: 40,
    style: { outline: '' },
    getAttribute: () => null,
    setAttribute: () => undefined,
    removeAttribute: () => undefined,
    getBoundingClientRect: () => ({ width: 90, height: 40, top: 8, bottom: 48 }),
  };
  let under: unknown[] = [badge, overlay, photo];
  const document = {
    baseURI: 'https://shop.com/kettle',
    images: [photo],
    elementsFromPoint: () => under,
    addEventListener: (_type: string, listener: (event: Record<string, unknown>) => void) => {
      handler = listener;
    },
  };
  const window: Record<string, unknown> = {
    ReactNativeWebView: { postMessage: (value: string) => sent.push(value) },
    getComputedStyle: () => ({ backgroundImage: 'none' }),
  };
  const run = (on: boolean) => new Function('window', 'document', 'location', pickModeScript(on))(window, document, { href: 'https://shop.com/kettle' });
  let prevented = false;
  const tap = () => handler?.({ clientX: 5, clientY: 5, preventDefault: () => { prevented = true; }, stopPropagation: () => undefined });

  run(true);
  tap();
  assert.equal(prevented, true);
  assert.deepEqual(parsePageMessage(sent[0]), {
    type: 'picked',
    url: 'https://shop.com/img/kettle-large.jpg',
    page: 'https://shop.com/kettle',
    alt: 'Kettle',
    details: { name: '', brand: '', model: '', url: 'https://shop.com/kettle' },
  });

  // One tap is enough: the mode switches itself off.
  tap();
  assert.equal(sent.length, 1);

  run(true);
  under = [overlay];
  tap();
  assert.deepEqual(parsePageMessage(sent[1]), { type: 'pickMiss' });
});

test('a tap on a large background image uses that picture', () => {
  const sent: string[] = [];
  let handler: ((event: Record<string, unknown>) => void) | undefined;
  const card = {
    tagName: 'DIV',
    getBoundingClientRect: () => ({ width: 280, height: 200, top: 40, bottom: 240 }),
  };
  const document = {
    baseURI: 'https://www.saucony.com/p',
    images: [],
    elementsFromPoint: () => [card],
    addEventListener: (_type: string, listener: (event: Record<string, unknown>) => void) => {
      handler = listener;
    },
  };
  const window = {
    ReactNativeWebView: { postMessage: (value: string) => sent.push(value) },
    getComputedStyle: () => ({ backgroundImage: 'url("https://cdn.saucony.com/omni.jpg")' }),
  };
  new Function('window', 'document', 'location', pickModeScript(true))(window, document, { href: 'https://www.saucony.com/p' });
  handler?.({ clientX: 10, clientY: 10, preventDefault: () => undefined, stopPropagation: () => undefined });
  const message = parsePageMessage(sent[0] ?? '');
  assert.equal(message?.type, 'picked');
  if (message?.type === 'picked') assert.equal(message.url, 'https://cdn.saucony.com/omni.jpg');
});

test('the collecting script reports product data, the social card and large pictures', () => {
  const sent: string[] = [];
  const photo = { currentSrc: 'https://shop.com/big.jpg', src: '', naturalWidth: 900, naturalHeight: 900, alt: 'Kettle', getBoundingClientRect: () => ({ width: 300, height: 300, top: 80 }) };
  const tiny = { currentSrc: 'https://shop.com/dot.png', src: '', naturalWidth: 1, naturalHeight: 1, alt: '', getBoundingClientRect: () => ({ width: 1, height: 1, top: 0 }) };
  const document = {
    title: 'Kettle | Shop',
    baseURI: 'https://shop.com/kettle',
    images: [photo, tiny],
    querySelectorAll: (selector: string) =>
      selector.startsWith('script')
        ? [{ textContent: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: 'Kettle', image: ['/media/kettle.jpg'] }) }]
        : [{ getAttribute: () => 'https://shop.com/social.jpg' }],
  };
  const window = { ReactNativeWebView: { postMessage: (value: string) => sent.push(value) }, pageYOffset: 0 };
  new Function('window', 'document', 'location', COLLECT_IMAGES_SCRIPT)(window, document, { href: 'https://shop.com/kettle' });

  const message = parsePageMessage(sent[0]);
  assert.equal(message?.type, 'images');
  if (message?.type !== 'images') return;
  assert.deepEqual(
    message.images.map((entry) => [entry.source, entry.url]),
    [
      ['product', 'https://shop.com/media/kettle.jpg'],
      ['meta', 'https://shop.com/social.jpg'],
      ['page', 'https://shop.com/big.jpg'],
    ]
  );
  assert.equal(pickBestImage(message.images, 'kettle')?.url, 'https://shop.com/big.jpg');
});
