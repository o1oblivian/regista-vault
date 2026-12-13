/**
 * The lengths the guided add offers for warranty and servicing, and how they are written out.
 */

export const WARRANTY_CHOICES = [12, 24, 36, 60, 120];
export const SERVICE_CHOICES = [3, 6, 12, 24];

export function monthsLabel(months: number): string {
  if (months % 12 === 0) return months === 12 ? '1 year' : `${months / 12} years`;
  return `${months} months`;
}

/** The listed length closest to `months`, so a suggestion like 14 months still lands on a chip. */
export function nearest(months: number, choices: readonly number[]): number {
  return choices.reduce((best, choice) => (Math.abs(choice - months) < Math.abs(best - months) ? choice : best));
}

export function leadText(days: readonly number[]): string {
  return days.map((day) => (day === 14 ? '2 weeks' : `${day} days`)).join(' and ');
}
