import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { cleanProductTitle, clipAtWord, isStoreBoilerplate, productTitleParts, tidy } from './textClean';

describe('tidy', () => {
  it('decodes entities so none reach the screen', () => {
    assert.equal(tidy('Stronger With You &ndash; Parfum'), 'Stronger With You – Parfum');
    assert.equal(tidy('Rum &amp; Cedarwood'), 'Rum & Cedarwood');
    assert.equal(tidy('Men&#39;s Progrid Omni 9'), "Men's Progrid Omni 9");
  });

  it('trims edge punctuation but keeps inner hyphens and slashes', () => {
    assert.equal(tidy('  "S101835-1003",  '), 'S101835-1003');
    assert.equal(tidy('Black/Torte;'), 'Black/Torte');
  });

  it('keeps a bracket that closes one opened inside the name', () => {
    assert.equal(tidy('Jazz (Black)'), 'Jazz (Black)');
    assert.equal(tidy('Kettle [1.7L]'), 'Kettle [1.7L]');
    assert.equal(tidy('(Black)'), 'Black');
    assert.equal(tidy('Jazz Black)'), 'Jazz Black');
  });
});

describe('cleanProductTitle', () => {
  it('strips a store and its search-engine text when the product title is left', () => {
    assert.equal(
      cleanProductTitle('Armani Beauty Stronger With You Absolutely | Perfume Online Shopping | Best Fragrances | The Fragrance Shop'),
      'Armani Beauty Stronger With You Absolutely'
    );
    assert.equal(
      cleanProductTitle('Armani Beauty Stronger With You &ndash; Perfume Online Shopping &#8226; Best Fragrances'),
      'Armani Beauty Stronger With You'
    );
    assert.equal(cleanProductTitle('Saucony Progrid Omni 9 - Free Shipping & Returns'), 'Saucony Progrid Omni 9');
    assert.equal(cleanProductTitle('Buy Online | Saucony Progrid Omni 9 | Official Site'), 'Saucony Progrid Omni 9');
  });

  it('still removes a named retailer and a trailing size', () => {
    assert.deepEqual(productTitleParts('Y Eau de Parfum at Nordstrom, Size 100ml'), { title: 'Y Eau de Parfum', size: '100ml' });
  });

  it('leaves a real title with hyphens, brackets or "best" in it alone', () => {
    assert.equal(cleanProductTitle('Sony WH-1000XM5 Wireless Noise-Cancelling Headphones'), 'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones');
    assert.equal(cleanProductTitle('Saucony Progrid Omni 9 (Torte/Black)'), 'Saucony Progrid Omni 9 (Torte/Black)');
    assert.equal(cleanProductTitle('Best Friends Forever Mug'), 'Best Friends Forever Mug');
    assert.equal(cleanProductTitle('Online Learning Tablet 10 inch'), 'Online Learning Tablet 10 inch');
    assert.equal(cleanProductTitle('Dyson V15 - Detect Absolute'), 'Dyson V15 - Detect Absolute');
  });

  it('keeps a title that is nothing but store text rather than returning blank', () => {
    assert.notEqual(cleanProductTitle('Perfume Online Shopping | Best Fragrances'), '');
  });

  it('decodes entities in the title it returns', () => {
    assert.equal(cleanProductTitle('Dolce &amp; Gabbana Light Blue'), 'Dolce & Gabbana Light Blue');
  });

  it('keeps a subtitle after a dash as the page wrote it, and joins pieces split by a bar with a space', () => {
    assert.equal(
      cleanProductTitle('Stronger With You &ndash; Parfum with Rum | Perfume Online Shopping'),
      'Stronger With You – Parfum with Rum'
    );
    assert.equal(cleanProductTitle('Armani Stronger With You | Parfum 100ml | Best Fragrances'), 'Armani Stronger With You Parfum 100ml');
  });

  it('does not repeat the brand when a piece is wholly inside a longer one', () => {
    assert.equal(cleanProductTitle('Saucony | Saucony Progrid Omni 9 | Free Shipping'), 'Saucony Progrid Omni 9');
  });
});

describe('productTitleParts on a seller’s keyword-packed title', () => {
  it('cuts a perfume listing back to its name and moves the size out of it', () => {
    assert.deepEqual(
      productTitleParts(
        'Khadlaj Perfumes Khadlaj Shiyaaka Sky 3.4 Ounce / 100 Ml Eau De Parfum Spray Citrus, Aromatic, Floral, Woody Long-Lasting Fragrance For Unisex'
      ),
      { title: 'Khadlaj Shiyaaka Sky Eau De Parfum', size: '100ml' }
    );
  });

  it('drops the house name that runs into the product line', () => {
    assert.deepEqual(productTitleParts('Giorgio Armani Armani Code Eau de Parfum Spray for Men 2.5 oz / 75 ml'), {
      title: 'Armani Code Eau de Parfum for Men',
      size: '75ml',
    });
  });

  it('drops the comma-separated keyword tail of a long title', () => {
    assert.deepEqual(
      productTitleParts('Giorgio Armani Acqua di Gio Profumo Eau de Parfum Spray 3.4 oz/100 ml for Men, Cologne for Men, Mens Fragrance, Eau de Parfum for Men'),
      { title: 'Giorgio Armani Acqua di Gio Profumo Eau de Parfum for Men', size: '100ml' }
    );
  });

  it('leaves a title that is already a name alone', () => {
    for (const title of [
      'Jazz (Black)',
      'Bora Bora Lounge Chair',
      'Dyson V15 Detect Absolute Cordless Vacuum Cleaner',
      'Samsung Galaxy S24 Ultra 5G Dual SIM 256GB Titanium Black',
      'Armani Code by Giorgio Armani for Men - 1.7 oz EDT Spray',
    ]) {
      assert.equal(productTitleParts(title).title, title);
    }
  });
});

describe('isStoreBoilerplate', () => {
  it('is true when every piece is shop or search-engine text', () => {
    assert.equal(isStoreBoilerplate('Perfume Online Shopping | Best Fragrances'), true);
    assert.equal(isStoreBoilerplate('Perfume Online Shopping &ndash; Best Fragrances | The Fragrance Shop'), true);
    assert.equal(isStoreBoilerplate('Free Shipping'), true);
  });

  it('is false when a product is named, however much shop text surrounds it', () => {
    assert.equal(isStoreBoilerplate('Saucony Progrid Omni 9 | Free Shipping'), false);
    assert.equal(isStoreBoilerplate('Dyson V15 Detect'), false);
    assert.equal(isStoreBoilerplate(''), false);
  });
});

describe('clipAtWord', () => {
  it('keeps a short value and cuts on a space, never inside a word', () => {
    assert.equal(clipAtWord('Alpha Beta', 40), 'Alpha Beta');
    assert.equal(clipAtWord('Alpha Beta Gamma', 12, '…'), 'Alpha Beta…');
    assert.equal(clipAtWord('Supercalifragilisticexpialidocious shoe', 10, '…'), 'Supercalifragilisticexpialidocious…');
  });
});
