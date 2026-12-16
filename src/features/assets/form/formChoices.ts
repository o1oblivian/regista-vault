import { WARRANTY_TERM_MONTHS } from '@/domain/assets/warranty';

/** Shown when a category from the other plan type is chosen. */
export const WRONG_CATEGORY =
  'File this record as Work / Business to use a trade category, or choose a household category.';

/** The warranty lengths offered as chips, in months. */
export const WARRANTY_OPTIONS = WARRANTY_TERM_MONTHS.map((months) => ({
  value: months,
  label: months % 12 === 0 ? `${months / 12} yr` : `${months} mo`,
}));
