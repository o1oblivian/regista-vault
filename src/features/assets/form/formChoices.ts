/** Shown when a category from the other plan type is chosen. */
export const WRONG_CATEGORY = 'That category belongs to the other plan. A Residential plan files household gear. A Commercial plan files business gear.';

/** The warranty lengths offered as chips, in months. */
export const WARRANTY_OPTIONS = [12, 24, 36, 60].map((months) => ({
  value: months,
  label: months % 12 === 0 ? `${months / 12} yr` : `${months} mo`,
}));
