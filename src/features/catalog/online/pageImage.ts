import { isStoreBoilerplate, looksLikeLocator, productTitleParts, tidy } from './textClean';

/**
 * Getting a product's photo out of a web page the person is looking at. The page is opened in an in-app browser;
 * a small script reports the pictures on it (or the one that was tapped), and these functions decide which is the
 * product and which is a logo, an icon or an advert. The same script reads the product's name, brand and model.
 * Pure, so the choosing can be tested without a browser.
 */

export type PageImageSource = 'product' | 'meta' | 'page';

export interface PageImage {
  url: string;
  /** Natural size in pixels. 0 when the page does not say (a structured-data or social-card picture). */
  width: number;
  height: number;
  source: PageImageSource;
  alt: string;
  /** How far down the page it sits, in pixels. */
  top: number;
  /** Displayed area in CSS pixels. 0 when the page did not measure it (a social card or structured-data picture). */
  area?: number;
}

/** What the open product page says about the item. Empty strings mean the page did not say. */
export interface PageDetails {
  name: string;
  brand: string;
  model: string;
  url: string;
}

export type PageMessage =
  | { type: 'images'; title: string; url: string; images: PageImage[]; details: PageDetails }
  | { type: 'picked'; url: string; page: string; alt: string; details: PageDetails }
  | { type: 'details'; details: PageDetails }
  | { type: 'pickMiss' };

const EMPTY_DETAILS: PageDetails = { name: '', brand: '', model: '', url: '' };
const NOT_A_BRAND_HOST = /^(?:google|bing|duckduckgo|yahoo|localhost|m|shop|store|www)$/i;

/** A trailing "| Saucony", or a style code sitting after a bar, comes off the product name. */
function splitStoreOrCode(title: string): { title: string; code?: string } {
  const pieces = title.split(/\s*\|\s*/).map((part) => part.trim()).filter(Boolean);
  if (pieces.length < 2) return { title };
  const tail = pieces[pieces.length - 1] ?? '';
  const head = pieces.slice(0, -1).join(' | ');
  if (head.length < 3) return { title };
  if (/^[A-Za-z0-9][A-Za-z0-9._-]{2,}$/.test(tail) && /\d/.test(tail)) return { title: head, code: tail };
  if (!/\d/.test(tail) && tail.split(/\s+/).length <= 3) return { title: head };
  return { title };
}

function brandFromHost(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '');
    const label = host.split('.')[0] ?? '';
    if (label.length < 2 || NOT_A_BRAND_HOST.test(label)) return '';
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return '';
  }
}

/** The name, brand, model and page address, cleaned the same way a catalog title is. */
export function cleanPageDetails(raw: { name?: string; brand?: string; model?: string; url?: string }): PageDetails {
  const url = /^https?:\/\//i.test(raw.url?.trim() ?? '') ? (raw.url ?? '').trim() : '';
  let title = tidy(raw.name ?? '');
  const codes: string[] = [];
  title = title.replace(/\[([A-Za-z0-9][A-Za-z0-9._-]{2,})\]/g, (_whole, code: string) => {
    codes.push(code);
    return ' ';
  });
  const split = splitStoreOrCode(title);
  title = split.title;
  let model = tidy(raw.model ?? '') || codes[0] || split.code || '';
  const named = productTitleParts(title);
  const name = named.title && !looksLikeLocator(named.title) && !isStoreBoilerplate(named.title) ? named.title : '';
  let brand = tidy(raw.brand ?? '');
  if (!brand || looksLikeLocator(brand) || brand.length > 40) brand = brandFromHost(url);
  if (model && (looksLikeLocator(model) || model.toLowerCase() === name.toLowerCase())) model = '';
  return { name, brand, model, url };
}

/**
 * Fills only the blank item fields from the page. A name, brand, model or source the scan already has stays.
 * A photo chosen on the page replaces whatever photo the scan carried.
 */
export function fieldsFromPage(
  existing: Record<string, string>,
  details: PageDetails | null,
  photo?: string
): Record<string, string> {
  const next = { ...existing };
  const blank = (key: string) => (next[key] ?? '').trim() === '';
  if (photo) next.photo = photo;
  if (!details) return next;
  if (blank('name') && details.name) next.name = details.name;
  if (blank('brand') && details.brand) next.brand = details.brand;
  if (blank('modelNumber') && details.model) next.modelNumber = details.model;
  if (blank('sourceUrl') && details.url) next.sourceUrl = details.url;
  return next;
}

/** The smallest picture worth keeping. Anything less looks soft once it fills the photo frame. */
export const MIN_SIDE = 200;
const MAX_CANDIDATES = 40;

const FLAT_SOURCES: readonly PageImageSource[] = ['product', 'meta', 'page'];

/** Words in an address or file name that mark a picture as page furniture and not a photo of the product. */
const FURNITURE =
  /(?:^|[/_\-.])(logo|sprite|icon|icons|favicon|avatar|banner|badge|placeholder|spacer|pixel|blank|loader|loading|flag|payment|visa|mastercard|paypal|amex|star|stars|rating|social|facebook|twitter|instagram|youtube|tiktok|pinterest|appstore|googleplay|qr|captcha|tracking|beacon|sizing|swatch|overlay)(?:[/_\-.@0-9]|$)/i;

/** A relative or protocol-relative picture address, as an absolute http(s) URL. Anything else is empty. */
export function absoluteImageUrl(url: string, pageUrl: string): string {
  const raw = url.trim();
  if (raw === '' || /^data:/i.test(raw) || /^blob:/i.test(raw)) return '';
  try {
    const abs = new URL(raw, pageUrl);
    if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return '';
    return abs.href;
  } catch {
    return '';
  }
}

/**
 * The highest-resolution address in a srcset, or `src` when the set is empty.
 * Width descriptors (`1600w`) outrank pixel densities (`2x`). Relative addresses are resolved against the page.
 */
export function largestImageUrl(src: string, srcset: string, pageUrl: string): string {
  let best = absoluteImageUrl(src, pageUrl);
  let bestWeight = 0;
  for (const part of srcset.split(',')) {
    const bits = part.trim().split(/\s+/);
    const candidate = absoluteImageUrl(bits[0] ?? '', pageUrl);
    if (!candidate) continue;
    const desc = bits[1] ?? '';
    let weight = 1;
    if (/w$/i.test(desc)) weight = Number.parseInt(desc, 10) || 1;
    else if (/x$/i.test(desc)) weight = Math.round((Number.parseFloat(desc) || 1) * 1000);
    if (weight >= bestWeight) {
      best = candidate;
      bestWeight = weight;
    }
  }
  return best;
}

/** A picture the app can download: a plain web address that is not an inline blob, a vector or an animation. */
export function isDownloadableImageUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  const path = url.split(/[?#]/, 1)[0].toLowerCase();
  return !/\.(?:svg|gif|ico)$/.test(path);
}

const SEARCH_URL = 'https://www.google.com/search?q=';

/**
 * What to open for what was typed in the address field: a full address as it is, something that looks like a site
 * (`sony.com/headphones`) with https in front, and anything else as a web search.
 */
export function webAddress(input: string): string {
  const text = input.trim();
  if (text === '') return '';
  if (/^https?:\/\/\S+$/i.test(text)) return text;
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[/?#]\S*)?$/i.test(text)) return `https://${text}`;
  return `${SEARCH_URL}${encodeURIComponent(text)}`;
}

/** The typed words when they are a search (what the product is called), and nothing when they are a web address. */
export function searchPhrase(input: string): string {
  const text = input.trim();
  return text !== '' && webAddress(text).startsWith(SEARCH_URL) ? text : '';
}

function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter((word, index, all) => all.indexOf(word) === index);
}

function usable(image: PageImage): boolean {
  if (!isDownloadableImageUrl(image.url)) return false;
  if (FURNITURE.test(image.url)) return false;
  const known = image.width > 0 && image.height > 0;
  if (!known) return true;
  if (Math.min(image.width, image.height) < MIN_SIDE) return false;
  const ratio = image.width / image.height;
  return ratio >= 0.4 && ratio <= 2.5;
}

function pixelArea(image: PageImage): number {
  if (image.area && image.area > 0) return image.area;
  if (image.width > 0 && image.height > 0) return image.width * image.height;
  return 0;
}

/**
 * The picture most likely to be the product itself, or null when the page has none worth using.
 * The largest visible product photo wins. A social-card or structured-data picture is used only when the page
 * has no photo large enough to crop. Logos, icons, sizing badges, vectors and anything small are never chosen.
 */
export function pickBestImage(images: readonly PageImage[], query = ''): PageImage | null {
  const wanted = words(query);
  const seen = new Set<string>();
  const usableImages: PageImage[] = [];
  for (const image of images) {
    if (seen.has(image.url)) continue;
    seen.add(image.url);
    if (!usable(image)) continue;
    usableImages.push(image);
  }
  const pictured = usableImages.filter((image) => pixelArea(image) >= MIN_SIDE * MIN_SIDE);
  const pool = pictured.length > 0 ? pictured : usableImages.filter((image) => image.source !== 'page');
  let best: PageImage | null = null;
  let bestArea = -1;
  let bestTie = -Infinity;
  for (const image of pool) {
    const area = pixelArea(image);
    const described = words(`${image.alt} ${image.url}`);
    const tie = wanted.filter((word) => described.includes(word)).length * 10 + (image.source === 'product' ? 2 : image.source === 'meta' ? 1 : 0);
    if (area > bestArea || (area === bestArea && tie > bestTie)) {
      best = image;
      bestArea = area;
      bestTie = tie;
    }
  }
  return best;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;
}

/** Reads what the script in the page sent back. Anything that is not a message from it is ignored. */
export function parsePageMessage(raw: string): PageMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Record<string, unknown>;

  const details = readDetails(message.details);
  if (message.type === 'details') return { type: 'details', details };
  if (message.type === 'pickMiss') return { type: 'pickMiss' };
  if (message.type === 'picked') {
    const url = text(message.url);
    return url === '' ? null : { type: 'picked', url, page: text(message.page), alt: text(message.alt), details };
  }
  if (message.type !== 'images' || !Array.isArray(message.images)) return null;

  const images: PageImage[] = [];
  for (const entry of message.images.slice(0, MAX_CANDIDATES)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const item = entry as Record<string, unknown>;
    const url = text(item.url);
    const source = FLAT_SOURCES.find((option) => option === item.source);
    if (url === '' || !source) continue;
    images.push({
      url,
      width: count(item.width),
      height: count(item.height),
      source,
      alt: text(item.alt),
      top: count(item.top),
      ...(count(item.area) > 0 ? { area: count(item.area) } : {}),
    });
  }
  return { type: 'images', title: text(message.title), url: text(message.url), images, details };
}

function readDetails(value: unknown): PageDetails {
  if (typeof value !== 'object' || value === null) return EMPTY_DETAILS;
  const raw = value as Record<string, unknown>;
  return cleanPageDetails({
    name: text(raw.name),
    brand: text(raw.brand),
    model: text(raw.model),
    url: text(raw.url),
  });
}

/**
 * Shared by the two scripts that run inside the page. A picture counts only when it is an img large enough to be the
 * product, on screen, and not a badge. Its address is the largest srcset candidate, made absolute.
 */
const PAGE_IMAGE_HELPERS = `
  var MIN_BOX = 120;
  var MIN_NATURAL = 120;
  function absolute(url) {
    if (!url || typeof url !== 'string') return '';
    var trimmed = url.trim();
    if (!trimmed || trimmed.indexOf('data:') === 0 || trimmed.indexOf('blob:') === 0) return '';
    try {
      var abs = new URL(trimmed, document.baseURI);
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') return '';
      return abs.href;
    } catch (e) { return ''; }
  }
  function attr(el, name) {
    return el && el.getAttribute ? (el.getAttribute(name) || '') : '';
  }
  function largestFromSrcset(srcset) {
    var best = '';
    var bestW = 0;
    String(srcset || '').split(',').forEach(function (part) {
      var bits = part.trim().split(/\\s+/);
      if (!bits[0]) return;
      var desc = bits[1] || '';
      var weight = 1;
      if (/w$/i.test(desc)) weight = parseInt(desc, 10) || 1;
      else if (/x$/i.test(desc)) weight = Math.round((parseFloat(desc) || 1) * 1000);
      var url = absolute(bits[0]);
      if (url && weight >= bestW) { best = url; bestW = weight; }
    });
    return { url: best, width: bestW };
  }
  function shown(img) {
    if (!img || (img.tagName && img.tagName !== 'IMG')) return false;
    var box = img.getBoundingClientRect ? img.getBoundingClientRect() : { width: 0, height: 0, top: 0, bottom: 0 };
    var style = window.getComputedStyle ? window.getComputedStyle(img) : {};
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (style.opacity !== undefined && style.opacity !== '' && parseFloat(style.opacity) === 0) return false;
    var width = box.width || 0;
    var height = box.height || 0;
    if (width < MIN_BOX || height < MIN_BOX) return false;
    var viewH = window.innerHeight || 0;
    var bottom = box.bottom || (box.top || 0) + height;
    if (viewH && (bottom < 0 || (box.top || 0) > viewH)) return false;
    if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth < MIN_NATURAL || img.naturalHeight < MIN_NATURAL) return false;
    return true;
  }
  function chosenUrl(img) {
    if (!shown(img)) return '';
    var current = absolute(img.currentSrc || attr(img, 'data-src') || img.src);
    var set = largestFromSrcset(attr(img, 'srcset') || attr(img, 'data-srcset'));
    if (set.url && set.width > (img.naturalWidth || 0)) return set.url;
    return current;
  }
  function textOf(value) {
    return typeof value === 'string' ? value.replace(/\\s+/g, ' ').trim() : '';
  }
  function metaContent(key) {
    if (!document.querySelectorAll) return '';
    var nodes = document.querySelectorAll('meta[property="' + key + '"], meta[name="' + key + '"]');
    for (var i = 0; i < nodes.length; i += 1) {
      var content = nodes[i].getAttribute ? (nodes[i].getAttribute('content') || '') : '';
      if (String(content).trim()) return String(content).trim();
    }
    return '';
  }
  var pageFacts = { name: '', brand: '', model: '', url: (location && location.href) || '' };
  function absorbFacts(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(absorbFacts); return; }
    if (node['@graph']) absorbFacts(node['@graph']);
    var type = node['@type'];
    var types = Array.isArray(type) ? type : (type ? [type] : []);
    var product = false;
    for (var t = 0; t < types.length; t += 1) {
      if (String(types[t]).toLowerCase().indexOf('product') !== -1) product = true;
    }
    if (!product) return;
    if (!pageFacts.name) pageFacts.name = textOf(node.name);
    var brand = node.brand;
    var brandName = typeof brand === 'string' ? brand : (brand && textOf(brand.name));
    if (!pageFacts.brand && brandName) pageFacts.brand = brandName;
    if (!pageFacts.model) pageFacts.model = textOf(node.sku) || textOf(node.mpn) || textOf(node.model);
  }
  function readPageFacts() {
    try {
      if (document.querySelectorAll) {
        var blocks = document.querySelectorAll('script[type="application/ld+json"]');
        for (var i = 0; i < blocks.length; i += 1) {
          try { absorbFacts(JSON.parse(blocks[i].textContent)); } catch (e) {}
        }
      }
      if (!pageFacts.name) pageFacts.name = metaContent('og:title') || metaContent('twitter:title');
      if (!pageFacts.name && document.querySelector) {
        var heading = document.querySelector('h1');
        if (heading && heading.textContent) pageFacts.name = String(heading.textContent);
      }
      if (!pageFacts.brand) pageFacts.brand = metaContent('product:brand') || metaContent('og:site_name');
    } catch (e) {}
    return pageFacts;
  }
`;

/**
 * Runs in the page. Reports the product pictures it can find: structured data (schema.org Product), the social-card
 * picture, and every large picture that is showing. Returns `true` as a WebView script must.
 */
export const COLLECT_IMAGES_SCRIPT = `(function () {
  ${PAGE_IMAGE_HELPERS}
  var out = [];
  function add(url, width, height, source, alt, top, area) {
    url = absolute(url);
    if (url) out.push({ url: url, width: width || 0, height: height || 0, source: source, alt: alt || '', top: top || 0, area: area || 0 });
  }
  function fromLd(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(fromLd); return; }
    var type = node['@type'];
    var isProduct = type === 'Product' || (Array.isArray(type) && type.indexOf('Product') !== -1);
    if (isProduct && node.image) {
      var images = Array.isArray(node.image) ? node.image : [node.image];
      images.forEach(function (image) {
        var url = typeof image === 'string' ? image : image && (image.url || image.contentUrl);
        if (url) add(url, image && image.width, image && image.height, 'product', node.name);
      });
    }
    if (node['@graph']) fromLd(node['@graph']);
    if (node.mainEntity) fromLd(node.mainEntity);
  }
  try {
    var blocks = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < blocks.length; i += 1) {
      try { fromLd(JSON.parse(blocks[i].textContent)); } catch (e) {}
    }
    var metas = document.querySelectorAll('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"], meta[name="twitter:image:src"]');
    for (var m = 0; m < metas.length; m += 1) add(metas[m].getAttribute('content'), 0, 0, 'meta', document.title);
    var shownImages = document.images;
    for (var k = 0; k < shownImages.length; k += 1) {
      var img = shownImages[k];
      var url = chosenUrl(img);
      if (!url) continue;
      var box = img.getBoundingClientRect();
      var set = largestFromSrcset(attr(img, 'srcset') || attr(img, 'data-srcset'));
      var width = set.url === url && set.width ? set.width : img.naturalWidth;
      add(url, width, img.naturalHeight, 'page', img.alt, box.top + (window.pageYOffset || 0), Math.round(box.width * box.height));
    }
  } catch (e) {}
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'images', title: document.title, url: location.href, images: out.slice(0, ${MAX_CANDIDATES}), details: readPageFacts() }));
})();
true;`;

/** Runs when the page loads, and again when Continue is tapped. Reports the name, brand, model and page address. */
export const PAGE_DETAILS_SCRIPT = `(function () {
  ${PAGE_IMAGE_HELPERS}
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'details', details: readPageFacts() }));
})();
true;`;

/**
 * Turns "tap a picture" on or off in the page. While it is on, only real product photos are outlined.
 * A tap reports the largest product photo under the finger. A badge or an empty overlay is ignored, and the
 * largest product photo on screen is used instead. A tap on no picture is reported as a miss.
 */
export function pickModeScript(on: boolean): string {
  return `(function () {
  var ON = ${on ? 'true' : 'false'};
  ${PAGE_IMAGE_HELPERS}
  window.__registaPick = ON;
  function areaOf(img) {
    var box = img.getBoundingClientRect();
    return (box.width || 0) * (box.height || 0);
  }
  function bestOf(list) {
    var best = null;
    var bestArea = 0;
    for (var i = 0; i < list.length; i += 1) {
      var url = chosenUrl(list[i]);
      if (!url) continue;
      var area = areaOf(list[i]);
      if (!best || area > bestArea) { best = { url: url, alt: list[i].alt || '' }; bestArea = area; }
    }
    return best;
  }
  function backgroundUrl(el) {
    if (!el || el.tagName === 'IMG' || !window.getComputedStyle) return '';
    var box = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
    if ((box.width || 0) < MIN_BOX || (box.height || 0) < MIN_BOX) return '';
    var style = window.getComputedStyle(el) || {};
    var image = String(style.backgroundImage || '');
    var match = /url\\((['"]?)(.*)\\1\\)/i.exec(image);
    if (!match || !match[2] || match[2] === 'none') return '';
    return absolute(match[2]);
  }
  function bestBackground(list) {
    for (var i = 0; i < list.length; i += 1) {
      var url = backgroundUrl(list[i]);
      if (url) return { url: url, alt: '' };
    }
    return null;
  }
  function outline(show) {
    var all = document.images;
    for (var i = 0; i < all.length; i += 1) {
      var img = all[i];
      var mark = show && chosenUrl(img);
      if (mark) {
        if (img.getAttribute('data-regista-outline') === null) img.setAttribute('data-regista-outline', img.style.outline || '');
        img.style.outline = '3px solid #E5231B';
      } else if (img.getAttribute('data-regista-outline') !== null) {
        img.style.outline = img.getAttribute('data-regista-outline');
        img.removeAttribute('data-regista-outline');
      }
    }
  }
  outline(ON);
  if (window.__registaPickInstalled) return;
  window.__registaPickInstalled = true;
  document.addEventListener('click', function (event) {
    if (!window.__registaPick) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    var stack = document.elementsFromPoint ? document.elementsFromPoint(event.clientX, event.clientY) : [event.target];
    var best = bestOf(stack);
    var tappedImage = false;
    for (var n = 0; n < stack.length; n += 1) {
      if (stack[n] && stack[n].tagName === 'IMG') tappedImage = true;
    }
    if (!best && tappedImage) best = bestOf(document.images);
    if (!best) best = bestBackground(stack);
    if (!best) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pickMiss' }));
      return;
    }
    window.__registaPick = false;
    outline(false);
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'picked', url: best.url, page: location.href, alt: best.alt, details: readPageFacts() }));
  }, true);
})();
true;`;
}
