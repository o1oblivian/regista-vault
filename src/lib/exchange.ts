/**
 * Exchange rates, so an item bought in one currency can be shown in the owner's home currency.
 * Every rate is "units of this currency per 1 US dollar". The built-in table is only a fallback for a phone that
 * has never been online; live rates replace it and are cached with their date.
 */
export const BUILT_IN_RATES: Readonly<Record<string, number>> = {
  USD: 1,
  AUD: 1.52,
  NZD: 1.68,
  CAD: 1.38,
  GBP: 0.79,
  EUR: 0.93,
  CHF: 0.88,
  INR: 84.5,
  SGD: 1.34,
  HKD: 7.8,
  JPY: 150,
  AED: 3.67,
  ZAR: 18.2,
};

export interface RateTable {
  /** ISO timestamp the rates were published or fetched. null for the built-in table. */
  asOf: string | null;
  rates: Readonly<Record<string, number>>;
}

let table: RateTable = { asOf: null, rates: BUILT_IN_RATES };

export function getRateTable(): RateTable {
  return table;
}

export function setRateTable(next: RateTable): void {
  table = { asOf: next.asOf, rates: { ...BUILT_IN_RATES, ...next.rates } };
}

/** Converts between two currencies. An unknown currency is left alone rather than guessed at. */
export function convertAmount(amount: number, from: string, to: string): number {
  if (from === to) return amount;
  const fromRate = table.rates[from];
  const toRate = table.rates[to];
  if (!fromRate || !toRate) return amount;
  return Math.round((amount / fromRate) * toRate * 100) / 100;
}

/** Validates a downloaded payload into a rate table, or null when it is not usable. */
export function parseRatePayload(payload: unknown, supported: readonly string[]): RateTable | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const record = payload as { result?: unknown; rates?: unknown; time_last_update_utc?: unknown };
  if (record.result !== 'success' || typeof record.rates !== 'object' || record.rates === null) return null;
  const incoming = record.rates as Record<string, unknown>;
  const rates: Record<string, number> = {};
  for (const code of supported) {
    const value = incoming[code];
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) rates[code] = value;
  }
  if (Object.keys(rates).length < supported.length) return null;
  const published = typeof record.time_last_update_utc === 'string' ? new Date(record.time_last_update_utc) : new Date();
  return { asOf: (Number.isNaN(published.getTime()) ? new Date() : published).toISOString(), rates };
}
