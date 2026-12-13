import { APPLIANCE_MODELS } from './appliances';
import { BAG_MODELS } from './bags';
import { ELECTRONIC_MODELS } from './electronics';
import { HOME_MODELS } from './home';
import type { ModelSpec } from './modelTypes';
import { TOOL_MODELS } from './tools';
import { WATCH_MODELS } from './watches';

/** Flagship models across watches, tech, appliances, luxury bags and tools, plus everyday home items. */
export const MODEL_CATALOG: readonly ModelSpec[] = [
  ...WATCH_MODELS,
  ...ELECTRONIC_MODELS,
  ...APPLIANCE_MODELS,
  ...BAG_MODELS,
  ...TOOL_MODELS,
  ...HOME_MODELS,
];

/** "Rolex Submariner Date": the brand once, even when the model name already starts with it. */
export function modelDisplayName({ brand, modelName }: Pick<ModelSpec, 'brand' | 'modelName'>): string {
  return modelName.toLowerCase().startsWith(brand.toLowerCase()) ? modelName : `${brand} ${modelName}`;
}
