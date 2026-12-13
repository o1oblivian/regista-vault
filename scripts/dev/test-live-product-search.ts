/**
 * Live check of the key-free product search. Run with `npx tsx scripts/dev/test-live-product-search.ts`.
 * It calls the public endpoints directly (no Supabase session, no provider keys) and prints what the Add screen gets,
 * including the photo (or the lack of one) for each result.
 */
import assert from 'node:assert/strict';

import { findProductPhoto, searchProductCatalog, verifyPhotoUrl } from '../../src/services/productCatalogSearch';

const NOISE = /\b(?:price|review|reviews|vs|login|support|manual|how|repair|repairs|near me)\b/i;

/** Queries that must answer, and the category the top result must have when a kind of product can be read live. */
const CHECKS: { query: string; category?: string }[] = [
  { query: 'iphone', category: 'tech' },
  { query: 'apple iphone', category: 'tech' },
  { query: 'lg television', category: 'tech' },
  { query: 'denon perl', category: 'audio' },
  { query: 'apple earbuds', category: 'audio' },
  { query: 'samsung fridge with screen', category: 'appliances' },
  { query: 'iphone 17 pro max' },
  // A misspelling: the shopping feed answers nothing, so the search must fix the spelling first.
  { query: 'goodwee inverter', category: 'appliances' },
];

/** Exact brand and model names that must get a photo, and a made-up one that must not. */
const PHOTO_CHECKS: { name: string; expected: boolean }[] = [
  { name: 'Denon PerL Pro', expected: true },
  { name: 'Goodwe Inverter 10KW', expected: true },
  { name: 'Dyson V15 Detect', expected: true },
  { name: 'zzqx blorp 9000', expected: false },
];

async function checkPhotos() {
  for (const { name, expected } of PHOTO_CHECKS) {
    const started = Date.now();
    const photo = await findProductPhoto(name);
    console.log(`\nphoto: ${name}  (${Date.now() - started} ms)\n  ${photo ?? '- none, the app shows its stand-in -'}`);
    if (photo) {
      assert.match(photo, /^https:\/\//, `${name}: https`);
      assert.equal(await verifyPhotoUrl(photo), true, `${name}: the photo loads and passes the same checks again`);
    }
    assert.equal(Boolean(photo), expected, `${name}: ${expected ? 'a photo' : 'no photo'}`);
  }
}

async function main() {
  await checkPhotos();
  for (const { query, category } of CHECKS) {
    const started = Date.now();
    const products = await searchProductCatalog(query);
    console.log(`\n${query}  (${Date.now() - started} ms, ${products.length} results)`);
    for (const product of products) {
      console.log(
        `  ${product.title.padEnd(40)} brand=${product.brand || '-'} category=${product.category ?? '-'} warranty=${product.warrantyMonths ?? '-'} photo=${product.imageUrl ? 'yes' : 'none'}`
      );
    }
    for (const product of products.filter((item) => item.imageUrl && item.id.startsWith('suggest:'))) {
      console.log(`    photo for ${product.title}: ${product.imageUrl}`);
    }

    assert.ok(products.length > 0, `${query}: expected live results`);
    for (const product of products) {
      assert.ok(product.title && product.id, `${query}: every result has a title and an id`);
      assert.doesNotMatch(product.title, NOISE, `${query}: "${product.title}" is not a product name`);
      assert.equal(product.category === undefined, product.warrantyMonths === undefined, `${query}: category and warranty come together`);
      if (product.imageUrl) assert.match(product.imageUrl, /^https:\/\//, `${query}: photos are https`);
    }
    if (category) assert.equal(products[0]?.category, category, `${query}: the top result is ${category}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
