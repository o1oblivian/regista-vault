export const DEFAULT_CURRENCY = 'AUD';

export interface CurrencyOption {
  code: string;
  country: string;
  /** The locale whose number style belongs to this currency, so the symbol reads naturally ('$', '£', '€'). */
  locale: string;
}

/** Currencies the owner can choose in Settings, by country. */
export const CURRENCY_OPTIONS: readonly CurrencyOption[] = [
  { code: 'AUD', country: 'Australia', locale: 'en-AU' },
  { code: 'NZD', country: 'New Zealand', locale: 'en-NZ' },
  { code: 'USD', country: 'United States', locale: 'en-US' },
  { code: 'CAD', country: 'Canada', locale: 'en-CA' },
  { code: 'GBP', country: 'United Kingdom', locale: 'en-GB' },
  { code: 'EUR', country: 'Eurozone', locale: 'en-IE' },
  { code: 'CHF', country: 'Switzerland', locale: 'de-CH' },
  { code: 'INR', country: 'India', locale: 'en-IN' },
  { code: 'SGD', country: 'Singapore', locale: 'en-SG' },
  { code: 'HKD', country: 'Hong Kong', locale: 'en-HK' },
  { code: 'JPY', country: 'Japan', locale: 'ja-JP' },
  { code: 'AED', country: 'United Arab Emirates', locale: 'en-AE' },
  { code: 'ZAR', country: 'South Africa', locale: 'en-ZA' },
];

export function isSupportedCurrency(code: string): boolean {
  return CURRENCY_OPTIONS.some((option) => option.code === code);
}

let activeCurrency = DEFAULT_CURRENCY;

/** The currency the owner picked in Settings. New items use it and totals are shown in it. */
export function getActiveCurrency(): string {
  return activeCurrency;
}

export function setActiveCurrency(code: string): void {
  if (isSupportedCurrency(code)) activeCurrency = code;
}

const formatters = new Map<string, Intl.NumberFormat>();

function getFormatter(currency: string, fractionDigits: number): Intl.NumberFormat {
  const key = `${currency}:${fractionDigits}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    const locale = CURRENCY_OPTIONS.find((option) => option.code === currency)?.locale ?? 'en-AU';
    formatter = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** Formats whole currency units, for example `1799` -> "$1,799". Pass `showCents` for exact amounts. */
export function formatMoney(amount: number, currency: string = activeCurrency, showCents = false): string {
  return getFormatter(currency, showCents ? 2 : 0).format(amount);
}

/** A short axis label, for example `296000` AUD -> "$296K". Uses the currency's own symbol. */
export function formatCompactMoney(amount: number, currency: string = activeCurrency): string {
  const locale = CURRENCY_OPTIONS.find((option) => option.code === currency)?.locale ?? 'en-AU';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: Math.abs(amount) >= 1_000_000 ? 1 : 0,
  }).format(amount);
}

/** US dollars as on a price tag: 6.99 -> "$6.99". The en-US locale keeps a plain $ symbol (en-AU would print US$). */
export function formatUsd(amount: number): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
}

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/** Parses user input such as "1,799.50" or "$450". Returns null when it is not a non-negative number. */
export function parseMoneyInput(text: string): number | null {
  const cleaned = text.replace(/[^0-9.]/g, '');
  if (cleaned === '' || cleaned.split('.').length > 2) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
