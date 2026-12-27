import { SUBSCRIPTION_TIER_IDS, type SubscriptionTier, type SubscriptionTierId } from '@/types/subscription';

import { packageForTier, type StorePackageRef } from './offeringLookup';

/** The parts of a RevenueCat package that carry what the store will actually charge. */
export interface PricedPackage extends StorePackageRef {
  packageType?: string;
  product: {
    identifier: string;
    /** Localised by the store, for example "A$7.49". This is what the buyer is charged and must be shown as is. */
    priceString: string;
    price: number;
    currencyCode: string;
    /** ISO 8601 duration such as "P1M", or null for a non-subscription product. */
    subscriptionPeriod?: string | null;
  };
}

export type BillingUnit = 'week' | 'month' | 'year';

export interface BillingPeriod {
  unit: BillingUnit;
  count: number;
}

/** What the store charges for one plan, ready to show. */
export interface StorePrice {
  tierId: SubscriptionTierId;
  priceString: string;
  amount: number;
  currency: string;
  period: BillingPeriod | null;
}

export type StorePrices = Partial<Record<SubscriptionTierId, StorePrice>>;

/** Reads "P1M", "P3M", "P1Y", "P1W" (and "P7D"). Anything else is unknown, never guessed. */
export function parsePeriod(iso: string | null | undefined): BillingPeriod | null {
  const match = /^P(\d+)([DWMY])$/i.exec(iso ?? '');
  if (!match) return null;
  const count = Number(match[1]);
  const code = (match[2] ?? '').toUpperCase();
  if (count < 1) return null;
  if (code === 'Y') return { unit: 'year', count };
  if (code === 'M') return { unit: 'month', count };
  if (code === 'W') return { unit: 'week', count };
  return count % 7 === 0 ? { unit: 'week', count: count / 7 } : null;
}

const PACKAGE_TYPE_PERIOD: Readonly<Record<string, BillingPeriod>> = {
  MONTHLY: { unit: 'month', count: 1 },
  TWO_MONTH: { unit: 'month', count: 2 },
  THREE_MONTH: { unit: 'month', count: 3 },
  SIX_MONTH: { unit: 'month', count: 6 },
  ANNUAL: { unit: 'year', count: 1 },
  WEEKLY: { unit: 'week', count: 1 },
};

const SHORT: Record<BillingUnit, string> = { week: 'wk', month: 'mo', year: 'yr' };
const LONG: Record<BillingUnit, string> = { week: 'week', month: 'month', year: 'year' };

/** "mo", "yr", "3 mo". Empty when the interval is unknown, so no interval is claimed. */
export function periodShort(period: BillingPeriod | null): string {
  if (!period) return '';
  return period.count === 1 ? SHORT[period.unit] : `${period.count} ${SHORT[period.unit]}`;
}

type PricingTranslator = (key: string, options?: Record<string, string | number>) => string;

/** "monthly", "every 3 months", "yearly"; null when unknown. */
export function periodWords(period: BillingPeriod | null, translate?: PricingTranslator): string | null {
  if (!period) return null;
  if (period.count === 1) {
    if (translate) return translate(`subscription.billing${period.unit.charAt(0).toUpperCase()}${period.unit.slice(1)}ly`);
    return period.unit === 'year' ? 'yearly' : period.unit === 'month' ? 'monthly' : 'weekly';
  }
  if (translate) {
    const tail = period.unit === 'year' ? 'Years' : period.unit === 'month' ? 'Months' : 'Weeks';
    return translate(`subscription.billingEvery${tail}`, { count: period.count });
  }
  return `every ${period.count} ${LONG[period.unit]}s`;
}

/** The store's price for every plan the offering can supply. A plan with no package, or no usable price, is left out. */
export function storePricesFrom(offerings: Parameters<typeof packageForTier<PricedPackage>>[0]): StorePrices {
  const prices: StorePrices = {};
  for (const tierId of SUBSCRIPTION_TIER_IDS) {
    const pack = packageForTier<PricedPackage>(offerings, tierId);
    if (!pack || typeof pack.product.priceString !== 'string' || pack.product.priceString === '') continue;
    prices[tierId] = {
      tierId,
      priceString: pack.product.priceString,
      amount: pack.product.price,
      currency: pack.product.currencyCode,
      period: parsePeriod(pack.product.subscriptionPeriod) ?? (pack.packageType ? (PACKAGE_TYPE_PERIOD[pack.packageType] ?? null) : null),
    };
  }
  return prices;
}

export interface PriceDisplay {
  /** The big figure: the store's own string when known, else the built-in fallback. */
  amount: string;
  /** What follows the figure: "AUD / mo", or just the currency code when the interval is unknown. */
  interval: string;
  source: 'store' | 'fallback';
  /** One sentence for screen readers. */
  spoken: string;
}

/** The currency of the built-in plan prices, shown when the store has not answered. */
const FALLBACK_CURRENCY = 'USD';

/**
 * What a plan card shows. A store price keeps the store's own formatting, and the ISO code is always written beside
 * it so AUD and USD cannot be mistaken. With no store price, the built-in figure is shown in US dollars and labelled
 * USD, whatever currency Settings uses.
 */
export function priceDisplay(
  tier: Pick<SubscriptionTier, 'name' | 'priceAud'>,
  store: StorePrice | undefined,
  formatFallback: (amount: number) => string,
  settingsCurrency = 'USD',
): PriceDisplay {
  if (store) {
    const code = (store.currency || settingsCurrency).toUpperCase();
    const short = periodShort(store.period);
    const words = periodWords(store.period);
    return {
      amount: store.priceString,
      interval: short === '' ? code : `${code} / ${short}`,
      source: 'store',
      spoken: `${tier.name}, ${store.priceString} ${code}${words ? `, billed ${words}` : ''}`,
    };
  }
  // The built-in figures are US dollars whatever currency Settings uses, so they are labelled USD. Labelling them
  // with the Settings currency would call 4.99 US dollars 4.99 Australian dollars.
  const amount = formatFallback(tier.priceAud);
  return {
    amount,
    interval: `${FALLBACK_CURRENCY} / mo`,
    source: 'fallback',
    spoken: `${tier.name}, about ${amount} ${FALLBACK_CURRENCY} per month, final price shown by the store`,
  };
}

/** "$7.49 AUD / mo": the figure and the code as one price tag. */
export function planPriceLabel(
  tier: Pick<SubscriptionTier, 'name' | 'priceAud'>,
  store: StorePrice | undefined,
  formatFallback: (amount: number) => string,
  settingsCurrency: string,
): string {
  const shown = priceDisplay(tier, store, formatFallback, settingsCurrency);
  return `${shown.amount} ${shown.interval}`;
}

/**
 * One line under a Plans header naming which currency the figures use. A live store price is in the store's own
 * currency. Without one, the built-in US-dollar figures are shown and the store's final price is the one charged.
 */
export function priceContextLine(currency: string, viaStore: boolean): string {
  return viaStore
    ? `Prices shown in ${currency.toUpperCase()} via store`
    : `Prices shown in ${FALLBACK_CURRENCY} · the store shows your final price`;
}

/** The currency code of the first live store price, when the store has answered. */
export function offeringCurrency(prices: StorePrices): string | null {
  for (const price of Object.values(prices)) {
    if (price?.currency) return price.currency.toUpperCase();
  }
  return null;
}

export type PricingDrift =
  | { kind: 'missing'; tierId: SubscriptionTierId }
  | { kind: 'interval'; tierId: SubscriptionTierId; store: string }
  | { kind: 'amount'; tierId: SubscriptionTierId; builtIn: number; store: number; currency: string };

/**
 * Compares the built-in plan table with what the store returned, so a price changed in the store (or a plan set up
 * with the wrong period) is noticed rather than silently contradicting the app. Amounts are only compared when the
 * store's currency is the one the built-in figures are written in (USD); other currencies cannot drift in a way we can
 * check, and the store string is shown for them anyway.
 */
export function auditPricing(tiers: readonly SubscriptionTier[], prices: StorePrices): PricingDrift[] {
  const drift: PricingDrift[] = [];
  for (const tier of tiers) {
    const store = prices[tier.id];
    if (!store) {
      drift.push({ kind: 'missing', tierId: tier.id });
      continue;
    }
    if (store.period && !(store.period.unit === 'month' && store.period.count === 1)) {
      drift.push({ kind: 'interval', tierId: tier.id, store: periodWords(store.period) ?? 'unknown' });
    }
    if (store.currency === 'USD' && Math.abs(store.amount - tier.priceAud) > 0.005) {
      drift.push({ kind: 'amount', tierId: tier.id, builtIn: tier.priceAud, store: store.amount, currency: store.currency });
    }
  }
  return drift;
}

/**
 * The billing sentence under the cards. It names the interval the store actually reports; when the plans disagree or
 * none is known it says the store shows the exact terms, instead of promising "monthly".
 */
export function billingNote(prices: StorePrices, storeName: string, translate?: PricingTranslator): string {
  const words = new Set(Object.values(prices).map((price) => periodWords(price.period, translate)));
  const only = words.size === 1 ? [...words][0] : null;
  if (translate) {
    return only
      ? translate('subscription.billingNoteBilled', { period: only, store: storeName })
      : translate('subscription.billingNoteTerms', { store: storeName });
  }
  const how = only ? `Billed ${only}` : 'Billing terms are shown by the store before you confirm';
  return `${how} through your ${storeName} account. It renews until you cancel in your store settings.`;
}