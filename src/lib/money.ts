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
  { code: 'CNY', country: 'China', locale: 'zh-CN' },
  { code: 'KRW', country: 'South Korea', locale: 'ko-KR' },
  { code: 'TWD', country: 'Taiwan', locale: 'zh-TW' },
  { code: 'THB', country: 'Thailand', locale: 'th-TH' },
  { code: 'MYR', country: 'Malaysia', locale: 'ms-MY' },
  { code: 'IDR', country: 'Indonesia', locale: 'id-ID' },
  { code: 'PHP', country: 'Philippines', locale: 'en-PH' },
  { code: 'VND', country: 'Vietnam', locale: 'vi-VN' },
  { code: 'BRL', country: 'Brazil', locale: 'pt-BR' },
  { code: 'MXN', country: 'Mexico', locale: 'es-MX' },
  { code: 'ARS', country: 'Argentina', locale: 'es-AR' },
  { code: 'CLP', country: 'Chile', locale: 'es-CL' },
  { code: 'COP', country: 'Colombia', locale: 'es-CO' },
  { code: 'PEN', country: 'Peru', locale: 'es-PE' },
  { code: 'SAR', country: 'Saudi Arabia', locale: 'en-SA' },
  { code: 'QAR', country: 'Qatar', locale: 'en-QA' },
  { code: 'KWD', country: 'Kuwait', locale: 'en-KW' },
  { code: 'TRY', country: 'Türkiye', locale: 'tr-TR' },
  { code: 'ILS', country: 'Israel', locale: 'en-IL' },
  { code: 'PLN', country: 'Poland', locale: 'pl-PL' },
  { code: 'CZK', country: 'Czechia', locale: 'cs-CZ' },
  { code: 'HUF', country: 'Hungary', locale: 'hu-HU' },
  { code: 'RON', country: 'Romania', locale: 'ro-RO' },
  { code: 'SEK', country: 'Sweden', locale: 'sv-SE' },
  { code: 'NOK', country: 'Norway', locale: 'nb-NO' },
  { code: 'DKK', country: 'Denmark', locale: 'da-DK' },
  { code: 'NGN', country: 'Nigeria', locale: 'en-NG' },
  { code: 'KES', country: 'Kenya', locale: 'en-KE' },
  { code: 'EGP', country: 'Egypt', locale: 'en-EG' },
];

export function isSupportedCurrency(code: string): boolean {
  return CURRENCY_OPTIONS.some((option) => option.code === code);
}

let activeCurrency = DEFAULT_CURRENCY;
const activeCurrencyListeners = new Set<() => void>();

/** The currency the owner picked in Settings. New items use it and totals are shown in it. */
export function getActiveCurrency(): string {
  return activeCurrency;
}

export function setActiveCurrency(code: string): void {
  if (!isSupportedCurrency(code) || code === activeCurrency) return;
  activeCurrency = code;
  for (const listener of activeCurrencyListeners) listener();
}

/** Lets mounted screens refresh the moment a currency change is written, before the live query debounce. */
export function subscribeActiveCurrency(listener: () => void): () => void {
  activeCurrencyListeners.add(listener);
  return () => activeCurrencyListeners.delete(listener);
}

/** Locale used for dates in receipts, dossiers and lists: the active currency's own country style. */
export function activeLocale(): string {
  return CURRENCY_OPTIONS.find((option) => option.code === activeCurrency)?.locale ?? 'en-AU';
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

/** Rounds to whole cents, so sums and conversions stay stable across re-renders and reloads. */
export function roundMoney(amount: number): number {
  return Number.isFinite(amount) ? fromCents(toCents(amount)) : 0;
}

/**
 * Parses user input such as "1,799.50", "1.799,50" or "$450". Returns null when it is not a non-negative number.
 * Dots and commas are read by their position, so decimal-comma countries type amounts naturally.
 */
export function parseMoneyInput(text: string): number | null {
  let cleaned = text.replace(/[^\d.,]/g, '');
  if (cleaned === '') return null;
  const lastDot = cleaned.lastIndexOf('.');
  const lastComma = cleaned.lastIndexOf(',');
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? '.' : ',';
    const thousands = decimal === '.' ? ',' : '.';
    cleaned = cleaned.split(thousands).join('');
    const parts = cleaned.split(decimal);
    if (parts.length > 2) return null;
    cleaned = parts.join('.');
  } else if (lastComma >= 0) {
    const parts = cleaned.split(',');
    if (parts.length > 2) {
      // "1,234,567" is thousands grouping; anything else with two commas is invalid.
      if (!parts.every((part) => /^\d+$/.test(part))) return null;
      cleaned = parts.join('');
    } else {
      const [whole = '', fraction = ''] = parts;
      // "1,799" is a thousands group; "12,50" is a decimal comma.
      cleaned = fraction.length === 3 && whole.length >= 1 && whole.length <= 3 ? `${whole}${fraction}` : `${whole}.${fraction}`;
    }
  } else if (lastDot >= 0) {
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      if (!parts.every((part) => /^\d+$/.test(part))) return null;
      if (parts.slice(1).some((part) => part.length !== 3)) return null;
      cleaned = parts.join('');
    }
  }
  if (!/^\d+(?:\.\d+)?$|^\.\d+$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) && value >= 0 ? value : null;
}
