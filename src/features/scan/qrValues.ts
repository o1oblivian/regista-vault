/**
 * Reading single values (dates, money, web addresses, warranty lengths) out of the loose text a QR code carries.
 */

import { tidy } from '@/features/catalog/online/textClean';
import { isValidIsoDate } from '@/lib/dates';

export function labelKey(label: string): string {
  return label.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function textOf(value: unknown): string {
  if (typeof value === 'string') return tidy(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

/** A positive warranty length, from a number of months or a number of years. */
export function warrantyMonthsFromText(value: string): number | undefined {
  const text = tidy(value).toLowerCase();
  const months = text.match(/^(\d{1,3})(?:\s*(?:months?|mos?\.?))?$/);
  if (months) {
    const count = Number(months[1]);
    return count >= 1 && count <= 120 ? count : undefined;
  }
  const years = text.match(/^(\d{1,2})\s*years?$/);
  if (years) {
    const count = Number(years[1]) * 12;
    return count >= 1 && count <= 120 ? count : undefined;
  }
  return undefined;
}

/** `YYYY-MM-DD`, a day-first date, a month/year, or a GS1 `YYMMDD`/`YYYYMMDD` value. */
export function normalizeDateValue(value: string): string | undefined {
  const text = tidy(value);
  if (isValidIsoDate(text)) return text;
  const yearFirst = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(text);
  if (yearFirst) {
    const iso = `${yearFirst[1]}-${yearFirst[2]!.padStart(2, '0')}-${yearFirst[3]!.padStart(2, '0')}`;
    return isValidIsoDate(iso) ? iso : undefined;
  }
  const dayFirst = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/.exec(text);
  if (dayFirst) {
    const year = dayFirst[3]!.length === 2 ? `20${dayFirst[3]}` : dayFirst[3]!;
    const iso = `${year}-${dayFirst[2]!.padStart(2, '0')}-${dayFirst[1]!.padStart(2, '0')}`;
    return isValidIsoDate(iso) ? iso : undefined;
  }
  const monthYear = /^(\d{1,2})[./-](\d{4})$/.exec(text);
  if (monthYear) {
    const month = Number(monthYear[1]);
    return month >= 1 && month <= 12 ? `${monthYear[2]}-${String(month).padStart(2, '0')}-01` : undefined;
  }
  const compact = /^(\d{2})(\d{2})(\d{2})$/.exec(text) ?? /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (!compact) return undefined;
  const year = compact[1]!.length === 2 ? `20${compact[1]}` : compact[1]!;
  const month = Number(compact[2]);
  const day = Number(compact[3]);
  if (month < 1 || month > 12 || day > 31) return undefined;
  const lastDay = new Date(Number(year), month, 0).getDate();
  const actualDay = day === 0 ? lastDay : day;
  if (actualDay > lastDay) return undefined;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(actualDay).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : undefined;
}

/** `YYYY-MM-DD` or a day-first date. Anything else is left unset. */
export function purchaseDateFromText(value: string): string | undefined {
  const text = tidy(value);
  if (isValidIsoDate(text)) return text;
  const parts = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!parts) return undefined;
  const iso = `${parts[3]}-${parts[2].padStart(2, '0')}-${parts[1].padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : undefined;
}

/** A printed amount such as `$1,299.00` or `199`. Anything that is not a price is left unset. */
export function moneyAmount(value: string): string | undefined {
  const match = tidy(value)
    .replace(/,/g, '')
    .match(/^(?:aud|usd|eur|gbp|\$|€|£)?\s*(\d+(?:\.\d{1,2})?)\s*(?:aud|usd|eur|gbp)?$/i);
  if (!match) return undefined;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000) return undefined;
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

export function httpUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** `example.com/register?m=1` is the same link as one that already has a scheme. */
export function promoteUrl(text: string): string {
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[a-z0-9.-]+\.[a-z]{2,}([/?#]|$)/i.test(text)) return `https://${text}`;
  return text;
}

/** Strips a wrapping quote or space so a code that starts with punctuation still parses. */
export function tidyRaw(raw: string): string {
  let text = raw.replace(/^\uFEFF/, '').trim();
  for (let i = 0; i < 3; i += 1) {
    const next = text.replace(/^[\s"'`“”‘’<>]+|[\s"'`“”‘’<>]+$/g, '').trim();
    if (next === text) break;
    text = next;
  }
  return text;
}
