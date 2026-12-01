import type { ModelSpec } from '@/data/modelCatalog';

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

/**
 * Turns an online result into a catalog entry. The name, brand, model number and photo come from the
 * result; the category is read from the title first and the category trail second; warranty and service
 * come from the same category rules as "Auto-Fetch Specs". The estimated price is a category figure, not the
 * product's price, so the purchase step asks for what was actually paid.
 */
export function onlineProductToSpec(product: OnlineProduct): ModelSpec {
  const category = detectCategoryFromText(product.title) ?? detectCategoryFromText(product.categoryPath);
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
    imageUrl: product.imageUrl ?? inferred.imageUrl,
  };
}
