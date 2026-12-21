import { isSupportedCurrency } from './money';

/** The locale fields Regista uses to choose a first-launch currency. */
export interface DeviceLocale {
  currencyCode?: string | null;
  regionCode?: string | null;
  languageRegionCode?: string | null;
  languageTag?: string | null;
}

/**
 * Country to the currency Settings offers. Eurozone countries share EUR.
 * Web never fills currencyCode, so the region on the language tag is the signal that matters there.
 */
const REGION_CURRENCY: Readonly<Record<string, string>> = {
  AU: 'AUD',
  NZ: 'NZD',
  US: 'USD',
  CA: 'CAD',
  GB: 'GBP',
  UK: 'GBP',
  CH: 'CHF',
  IN: 'INR',
  SG: 'SGD',
  HK: 'HKD',
  JP: 'JPY',
  AE: 'AED',
  ZA: 'ZAR',
  AT: 'EUR',
  BE: 'EUR',
  CY: 'EUR',
  DE: 'EUR',
  EE: 'EUR',
  ES: 'EUR',
  FI: 'EUR',
  FR: 'EUR',
  GR: 'EUR',
  HR: 'EUR',
  IE: 'EUR',
  IT: 'EUR',
  LT: 'EUR',
  LU: 'EUR',
  LV: 'EUR',
  MT: 'EUR',
  NL: 'EUR',
  PT: 'EUR',
  SI: 'EUR',
  SK: 'EUR',
};

/** The two-letter region at the end of a language tag, such as AU in en-AU or zh-Hans-AU. */
export function regionFromLanguageTag(tag: string | null | undefined): string | null {
  if (!tag) return null;
  const parts = tag.split(/[-_]/);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index] ?? '';
    if (/^[A-Za-z]{2}$/.test(part)) return part.toUpperCase();
  }
  return null;
}

function currencyForRegion(region: string | null | undefined): string | null {
  if (!region) return null;
  const code = REGION_CURRENCY[region.toUpperCase()];
  return code && isSupportedCurrency(code) ? code : null;
}

/**
 * The currency for one device locale. Region and language tag win over currencyCode, because a
 * browser reports en-AU with a null currency, and a mismatched currency must not turn Australia into USD.
 */
export function currencyFromLocale(locale: DeviceLocale): string | null {
  const fromRegion =
    currencyForRegion(locale.regionCode) ??
    currencyForRegion(locale.languageRegionCode) ??
    currencyForRegion(regionFromLanguageTag(locale.languageTag));
  if (fromRegion) return fromRegion;
  const currency = locale.currencyCode?.toUpperCase() ?? '';
  return currency && isSupportedCurrency(currency) ? currency : null;
}

/** The first locale in the device's preference list that maps to a currency Regista offers. */
export function currencyFromLocales(locales: readonly DeviceLocale[]): string | null {
  for (const locale of locales) {
    const code = currencyFromLocale(locale);
    if (code) return code;
  }
  return null;
}

/** IANA time zones whose country has a currency Regista offers. Australia is listed in full so a US English locale still lands on AUD. */
const TIME_ZONE_CURRENCY: Readonly<Record<string, string>> = {
  'Australia/Adelaide': 'AUD',
  'Australia/Brisbane': 'AUD',
  'Australia/Broken_Hill': 'AUD',
  'Australia/Currie': 'AUD',
  'Australia/Darwin': 'AUD',
  'Australia/Eucla': 'AUD',
  'Australia/Hobart': 'AUD',
  'Australia/Lindeman': 'AUD',
  'Australia/Lord_Howe': 'AUD',
  'Australia/Melbourne': 'AUD',
  'Australia/Perth': 'AUD',
  'Australia/Sydney': 'AUD',
  'Pacific/Auckland': 'NZD',
  'Pacific/Chatham': 'NZD',
  'America/New_York': 'USD',
  'America/Chicago': 'USD',
  'America/Denver': 'USD',
  'America/Los_Angeles': 'USD',
  'America/Phoenix': 'USD',
  'America/Anchorage': 'USD',
  'Pacific/Honolulu': 'USD',
  'America/Toronto': 'CAD',
  'America/Vancouver': 'CAD',
  'America/Edmonton': 'CAD',
  'America/Winnipeg': 'CAD',
  'America/Halifax': 'CAD',
  'Europe/London': 'GBP',
  'Europe/Dublin': 'EUR',
  'Europe/Paris': 'EUR',
  'Europe/Berlin': 'EUR',
  'Europe/Madrid': 'EUR',
  'Europe/Rome': 'EUR',
  'Europe/Amsterdam': 'EUR',
  'Europe/Brussels': 'EUR',
  'Europe/Vienna': 'EUR',
  'Europe/Lisbon': 'EUR',
  'Europe/Athens': 'EUR',
  'Europe/Helsinki': 'EUR',
  'Europe/Zurich': 'CHF',
  'Asia/Kolkata': 'INR',
  'Asia/Calcutta': 'INR',
  'Asia/Singapore': 'SGD',
  'Asia/Hong_Kong': 'HKD',
  'Asia/Tokyo': 'JPY',
  'Asia/Dubai': 'AED',
  'Africa/Johannesburg': 'ZAR',
};

export function currencyFromTimeZone(timeZone: string | null | undefined): string | null {
  if (!timeZone) return null;
  const code = TIME_ZONE_CURRENCY[timeZone];
  return code && isSupportedCurrency(code) ? code : null;
}

function localeIsAustralian(locale: DeviceLocale): boolean {
  return currencyFromLocale({ ...locale, currencyCode: null }) === 'AUD';
}

/**
 * First-launch currency. An Australian time zone, or an Australian primary locale, wins over a leading
 * English (United States) language. That pairing is common here and would otherwise save USD.
 * A saved Settings choice is applied later and is not part of this decision.
 */
export function currencyFromDevice(locales: readonly DeviceLocale[], timeZone?: string | null): string | null {
  const zone = currencyFromTimeZone(timeZone);
  const primary = locales[0];
  if (zone === 'AUD' || (primary !== undefined && localeIsAustralian(primary))) return 'AUD';
  if (zone === null && locales.some(localeIsAustralian)) return 'AUD';
  return currencyFromLocales(locales) ?? zone;
}
