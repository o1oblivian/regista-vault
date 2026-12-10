import type { ModelSpec } from '@/data/modelCatalog';
import { ASSET_CATEGORIES } from '@/types/asset';

import { detectCategoryFromText, inferSpec } from '../logic/specHeuristics';
import { findKnownWarranty } from './knownWarranties';
import type { OnlineProduct } from './upcItemDb';

const MAX_MODEL_NAME = 90;

/** The title without a leading brand, so "Sonos Era 300" under brand "Sonos" reads "Era 300". */
function stripBrand(title: string, brand: string): string {
  if (brand === '') return title;
  const lowerTitle = title.toLowerCase();
  const lowerBrand = brand.toLowerCase();
  if (!lowerTitle.startsWith(lowerBrand)) return title;
  const rest = title.slice(brand.length).replace(/^[\s\-:,]+/, '');
  return rest === '' ? title : rest;
}

function clip(text: string): string {
  return text.length <= MAX_MODEL_NAME ? text : `${text.slice(0, MAX_MODEL_NAME - 1).trimEnd()}…`;
}

/** The category's picture for a product, or undefined when the category has none. It is never a photo of this model. */
export function standInPhoto(product: OnlineProduct): string | undefined {
  return onlineProductToSpec({ ...product, imageUrl: undefined }).imageUrl || undefined;
}

/**
 * Turns an online result into a catalog entry. The name, brand, model number and photo come from the
 * result; the category is read from the title first and the category trail second; warranty and service
 * come from the same category rules as "Auto-Fetch Specs". The estimated price is a category figure, not the
 * product's price, so the purchase step asks for what was actually paid.
 *
 * A result with no photo of its own gets the category's picture, marked `imageIsStandIn` so the screen that
 * shows it can say it is not this exact model.
 */
export function onlineProductToSpec(product: OnlineProduct): ModelSpec {
  // The live search names a category when the title holds a product-type word. Only a real Regista category counts.
  const hinted = ASSET_CATEGORIES.find((candidate) => candidate === product.category);
  const category = detectCategoryFromText(product.title) ?? detectCategoryFromText(product.categoryPath) ?? hinted;
  const modelName = clip(stripBrand(product.title, product.brand));
  const inferred = inferSpec(product.brand ? `${product.brand} ${modelName}` : product.title, category).spec;

  const known = findKnownWarranty(product);

  return {
    ...inferred,
    id: `online-${product.id}`,
    // The manufacturer's published term beats the category's usual one.
    warrantyMonths: known?.months ?? inferred.warrantyMonths,
    brand: product.brand || inferred.brand,
    modelName: product.brand ? modelName : inferred.modelName,
    // Not inferSpec's guess: it takes the first word with a digit, which in "3 Seater Sofa" is the "3".
    defaultRefNumber: product.model || 'Not specified',
    // The product's own photo when there is one. Otherwise the category's picture, flagged so it is never passed off
    // as this model.
    imageUrl: product.imageUrl ?? inferred.imageUrl,
    imageIsStandIn: product.imageUrl ? undefined : inferred.imageIsStandIn,
  };
}
