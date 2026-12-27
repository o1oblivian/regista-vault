/**
 * The scripts run inside a product page in the in-app browser, to collect its pictures and its details. Kept as text because they run in the page, not in the app.
 */

import { MAX_CANDIDATES } from './pageImage';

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
  function plain(value) {
    if (Array.isArray(value)) value = value[0];
    if (typeof value === 'number') return String(value);
    if (value && typeof value === 'object') return plain(value.name);
    return textOf(value).slice(0, 200);
  }
  function specRow(row) {
    if (!row || typeof row !== 'object') return null;
    var value = row.value;
    var unit = row.unitText || row.unitCode;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      unit = unit || value.unitText || value.unitCode;
      value = value.value;
    }
    if (Array.isArray(value) && value.length !== 1) return null;
    var name = plain(row.name) || plain(row.propertyID);
    value = plain(value);
    return name && value ? { name: name, value: value, unit: plain(unit) } : null;
  }
  function readVisibleSpecs() {
    var rows = [];
    var wanted = /^(?:brand|manufacturer|sku|mpn|model|colou?r|(?:product\\s+)?(?:size|weight)|mass|cable\\s+length|length|dimensions?|(?:internal\\s+|total\\s+)?storage(?: capacity)?|memory|ram|(?:battery\\s+)?(?:energy|capacity)|(?:usable|useable)\\s+energy|battery(?:\\s+(?:capacity|energy|type|voltage|life))?|compatible\\s+with|compatibility|works?\\s+with|(?:device\\s+)?(?:screen|display)\\s+(?:size|diagonal)|(?:dust )?bin |(?:[a-z]+ )*(?:capacity|power|wattage|voltage|volts)|energy |place settings)/i;
    var unitCue = /(?:(?:\\d[\\d.,]*)\\s*(?:kwh|mwh|wh|mah|ah|kva|va|kw|watts?|w|volts?|v|tb|gb|mb|lbs?|litres?|liters?|liters?|ltrs?|ml|l|mm|cm|in(?:ch(?:es)?)?|kg|g)\\b)|(?:\\d+(?:\\.\\d+)?(?:\\s*(?:mm|cm|in))?\\s*[x×*]\\s*\\d+(?:\\.\\d+)?(?:\\s*(?:mm|cm|in))?\\s*[x×*]\\s*\\d+(?:\\.\\d+)?\\s*(?:mm|cm|in)\\b)/i;
    function cleanLine(value) {
      return textOf(String(value || '')).replace(/^[\\s\\u2022\\u00b7\\u2023\\u2219\\u25e6*•\\-–—]+/, '');
    }
    function pairOf(line) {
      if (!line || line.length > 140) return null;
      var colon = /^([^:]{2,40}):\\s*(.+)$/.exec(line);
      if (colon) return [colon[1], colon[2]];
      var dash = /^([^:]{2,40}?)\\s+[-–—]\\s+(.+)$/.exec(line);
      if (dash) return [dash[1], dash[2]];
      return null;
    }
    function keep(name, value) {
      name = textOf(String(name || '').replace(/\\s*:\\s*$/, ''));
      value = textOf(String(value || ''));
      if (!name || !value || name.length > 40 || value.length > 120) return;
      if (!wanted.test(name) && !(unitCue.test(value) && /^[A-Za-z][A-Za-z0-9 ()/._-]{1,38}$/.test(name))) return;
      if (rows.length >= 60) return;
      for (var r = 0; r < rows.length; r += 1) {
        if (rows[r].name.toLowerCase() === name.toLowerCase()) return;
      }
      rows.push({ name: name, value: value });
    }
    function unitLine(line) {
      if (!line || line.length > 140) return;
      var energy = /(?<![\\w./-])(\\d[\\d.,]*)\\s*(?:kwh|mwh|wh|mah|ah)(?![a-z])(?!\\s*(?:\\/\\s*(?:year|yr|annum|a|pa|p\\.?\\s*a\\.?)|(?:per|a)\\s+(?:year|annum))\\b)/i.exec(line);
      if (energy) keep('Capacity', energy[0]);
      else {
        var volume = /(?<![\\w./-])(\\d[\\d.,]*)\\s*(?:litres?|liters?|ltrs?|ml|l)(?![a-z])/i.exec(line);
        if (volume) keep('Capacity', volume[0]);
      }
      var power = /(?<![\\w./-])(\\d[\\d.,]*)\\s*(?:kw|w)(?:atts?)?(?![a-z])/i.exec(line);
      if (power) keep('Power', power[0]);
    }
    try {
      // Every node: shops with large menus push the specification table well past the first few thousand elements,
      // and a collapsed accordion still holds its rows in the page. Only leaf and two-cell rows are read, so the
      // sweep stays cheap on a long page.
      var nodes = document.querySelectorAll('tr, dt, dd, li, div, p, span, h1, h2, h3, h4, h5, h6');
      for (var i = 0; i < nodes.length && rows.length < 60; i += 1) {
        var node = nodes[i];
        if (!node) continue;
        if (typeof node.closest === 'function' && node.closest('nav, header, footer, script, style')) continue;
        var cells = node.children || [];
        var stripped = textOf(node.textContent);
        var line = cleanLine(stripped);
        if (node.tagName === 'DT') {
          keep(textOf(node.textContent), textOf(node.nextElementSibling && node.nextElementSibling.textContent));
        } else if (cells.length === 2) {
          keep(textOf(cells[0].textContent), textOf(cells[1].textContent));
          if (node.tagName === 'LI') unitLine(line);
        } else if (cells.length <= 1) {
          var pair = pairOf(line);
          if (pair) {
            keep(pair[0], pair[1]);
          } else {
            unitLine(line);
            if (cells.length === 1) {
              var keyRaw = textOf(cells[0] && cells[0].textContent);
              var keyText = keyRaw.replace(/\\s*:\\s*$/, '');
              var rest = stripped.indexOf(keyRaw) === 0 ? textOf(stripped.slice(keyRaw.length)) : '';
              if (keyText && keyText.length <= 40 && rest) keep(keyText, rest);
            }
          }
        }
      }
    } catch (e) {}
    return rows;
  }
  function readProductHeadings() {
    var out = [];
    try {
      var nodes = document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]');
      for (var i = 0; i < nodes.length && out.length < 30; i += 1) {
        var node = nodes[i];
        if (!node) continue;
        if (typeof node.closest === 'function' && node.closest('nav, header, footer, script, style')) continue;
        var heading = textOf(node.textContent);
        if (!heading || heading.length > 160 || out.indexOf(heading) !== -1) continue;
        out.push(heading);
      }
    } catch (e) {}
    return out;
  }
  function expandSpecSections() {
    var clicked = false;
    try {
      var details = document.querySelectorAll('details');
      for (var i = 0; i < details.length; i += 1) {
        if (details[i]) details[i].open = true;
      }
    } catch (e) {}
    try {
      var triggers = document.querySelectorAll('button, [role="button"], [role="tab"], summary, [aria-expanded]');
      for (var j = 0; j < triggers.length && j < 40; j += 1) {
        var trigger = triggers[j];
        if (!trigger || !trigger.click || trigger.__registaSpecsOpened) continue;
        var text = textOf(trigger.textContent);
        if (text.length > 40 || !/^(?:specs?|specifications?|product\\s+(?:specs?|specifications?|details?|description|information)|details?|description|overview|technical\\s+(?:details?|specifications?)|additional\\s+information|item\\s+details?|at\\s+a\\s+glance|(?:view|show|full)\\s+(?:specs?|details?))\\b/i.test(text)) continue;
        var attr = trigger.getAttribute;
        if (attr && (attr.call(trigger, 'aria-expanded') === 'true' || attr.call(trigger, 'aria-selected') === 'true')) continue;
        trigger.__registaSpecsOpened = true;
        try { trigger.click(); clicked = true; } catch (e) {}
      }
    } catch (e) {}
    return clicked;
  }
  function readDetailsCopy() {
    var seen = {};
    var parts = [];
    var total = 0;
    function add(value) {
      var cleaned = textOf(value);
      if (!cleaned || cleaned.length < 8) return;
      var key = cleaned.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      var room = 1600 - total;
      if (room <= 0) return;
      parts.push(cleaned.length > room ? cleaned.slice(0, room) : cleaned);
      total += Math.min(cleaned.length, room);
    }
    try {
      add(metaContent('og:description'));
      add(metaContent('description'));
      add(metaContent('twitter:description'));
    } catch (e) {}
    try {
      var blocks = document.querySelectorAll('[data-testid*="description" i], [class*="product-details" i], [class*="productDetails" i], [id*="description" i], [class*="description" i]');
      for (var i = 0; i < blocks.length && i < 8; i += 1) add(blocks[i] && blocks[i].textContent);
    } catch (e) {}
    try {
      var items = document.querySelectorAll('li, [role="listitem"]');
      for (var k = 0; k < items.length && k < 120; k += 1) {
        var item = items[k];
        if (!item) continue;
        if (typeof item.closest === 'function' && item.closest('nav, header, footer, script, style')) continue;
        add(item.textContent);
      }
    } catch (e) {}
    try {
      var heads = document.querySelectorAll('h2, h3, h4, h5, h6, strong, summary, button, [role="heading"], [role="tab"]');
      for (var j = 0; j < heads.length && j < 120; j += 1) {
        var head = heads[j];
        if (!head) continue;
        var label = textOf(head.textContent);
        if (!/^(?:product\\s+)?(?:details?|description|overview|about (?:this )?(?:product|item))$/i.test(label)) continue;
        var next = head.nextElementSibling;
        if (next) add(next.textContent);
        var parent = head.parentElement;
        if (parent && parent.textContent) {
          var whole = textOf(parent.textContent);
          if (whole.length <= 1800) add(whole);
        }
      }
    } catch (e) {}
    return parts.join(' ');
  }
  function readExplicitAttributes() {
    var out = { color: '', size: '' };
    function first(keys) {
      if (!document.querySelectorAll) return '';
      for (var k = 0; k < keys.length; k += 1) {
        var nodes = document.querySelectorAll('[' + keys[k] + ']');
        for (var i = 0; i < nodes.length && i < 6; i += 1) {
          var value = textOf(attr(nodes[i], keys[k]));
          if (value && value.length <= 30 && value.indexOf('#') !== 0 && !/^(?:default|none)$/i.test(value)) return value;
        }
      }
      return '';
    }
    try {
      out.color = first(['data-color', 'data-colour']);
      out.size = first(['data-size', 'data-length']);
    } catch (e) {}
    return out;
  }
  function readProduct() {
    var products = [];
    function visit(node, depth) {
      if (!node || typeof node !== 'object' || depth > 6 || products.length >= 20) return;
      if (Array.isArray(node)) { node.forEach(function (item) { visit(item, depth + 1); }); return; }
      if (node['@graph']) visit(node['@graph'], depth + 1);
      if (node.mainEntity) visit(node.mainEntity, depth + 1);
      var types = [].concat(node['@type'] || []).map(function (type) { return String(type).toLowerCase(); });
      if (!types.some(function (type) { return /(^|[/:])(product|productgroup|individualproduct|productmodel)$/.test(type); })) return;
      products.push({
        name: plain(node.name), brand: plain(node.brand), manufacturer: plain(node.manufacturer),
        model: plain(node.model), mpn: plain(node.mpn), sku: plain(node.sku), color: plain(node.color),
        size: plain(node.size), description: plain(node.description).slice(0, 800),
        specs: [].concat(node.additionalProperty || []).slice(0, 80).map(specRow).filter(Boolean)
      });
    }
    try {
      if (document.querySelectorAll) {
        var blocks = document.querySelectorAll('script[type="application/ld+json"]');
        for (var i = 0; i < blocks.length; i += 1) {
          try { visit(JSON.parse(blocks[i].textContent), 0); } catch (e) {}
        }
      }
    } catch (e) {}
    return {
      url: (location && location.href) || '', title: textOf(document.title).slice(0, 300),
      ogTitle: metaContent('og:title').slice(0, 300), ogBrand: metaContent('product:brand').slice(0, 200),
      ogModel: metaContent('product:mfr_part_no').slice(0, 200),
      ogColor: metaContent('product:color').slice(0, 80), ogSize: metaContent('product:size').slice(0, 80),
      description: readDetailsCopy(), attributes: readExplicitAttributes(), headings: readProductHeadings(),
      products: products, visible: readVisibleSpecs()
    };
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
  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'images', title: document.title, url: location.href, images: out.slice(0, ${MAX_CANDIDATES}), details: readPageFacts(), product: readProduct() }));
})();
true;`;

/** Runs when the page loads, and again when Continue is tapped. Reports the name, brand, model and page address. */
export const PAGE_DETAILS_SCRIPT = `(function () {
  ${PAGE_IMAGE_HELPERS}
  function send() {
    window.__registaDetailsPending = false;
    var text = JSON.stringify({ type: 'details', details: readPageFacts(), product: readProduct() });
    if (window.__registaLastDetails === text) return;
    window.__registaLastDetails = text;
    window.ReactNativeWebView.postMessage(text);
  }
  if (window.__registaDetailsPending) return;
  var before = readVisibleSpecs().length;
  var copyBefore = readDetailsCopy().length;
  var clicked = expandSpecSections();
  if (!clicked) {
    send();
    return;
  }
  // A closed SPECS or Details accordion fills in after the click's render. Wait briefly for it, then report once.
  if (readVisibleSpecs().length > before || readDetailsCopy().length > copyBefore) {
    send();
    return;
  }
  window.__registaDetailsPending = true;
  var waited = 0;
  function settle() {
    waited += 100;
    if (readVisibleSpecs().length > before || readDetailsCopy().length > copyBefore || waited >= 500) {
      send();
      return;
    }
    setTimeout(settle, 100);
  }
  setTimeout(settle, 100);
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
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'picked', url: best.url, page: location.href, alt: best.alt, details: readPageFacts(), product: readProduct() }));
  }, true);
})();
true;`;
}
